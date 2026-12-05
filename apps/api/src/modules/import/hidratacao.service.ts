// Hidratação de um município pelo cnpj.ws (HU-02.6). Usada na carga inicial do
// município-piloto e, depois, na atualização semanal (HU-07).
// Sem `confirmar`, só lista os CNPJs e estima as consultas, sem gravar nada.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { HidratarArgs } from "@caninde/shared";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ForbiddenError, NotFoundError } from "../../common/errors/index.js";
import {
  CnpjWsClient,
  CnpjWsHttpError,
  CnpjWsNotFoundError,
  CnpjWsResponseError,
} from "./cnpjws/cnpjws.client.js";
import { type MappedCompany, mapCnpjWsResponse } from "./cnpjws/cnpjws.mapper.js";
import { HidratacaoRepository, STATUS_SINCRONIZACAO } from "./hidratacao.repository.js";

const INTERVALO_LOG_PROGRESSO = 100;

export interface HidratacaoInput extends HidratarArgs {
  // Onde gravar os CNPJs com erro, um por linha. Sem valor, não grava arquivo.
  arquivoErros?: string;
}

export interface RelatorioHidratacao {
  confirmado: boolean;
  totalCnpjs: number;
  paginas: number;
  // Uma consulta /cnpj por CNPJ listado.
  estimativaConsultas: number;
  gravados: number;
  erros: number;
  // Empresas gravadas cujo código IBGE não está em municipalities.
  semMunicipio: number;
  cnpjsComErro: string[];
  sincronizacaoId: string | null;
}

// A resposta de uma empresa não pôde ser convertida pelo mapeador.
class CnpjWsMappingError extends CnpjWsResponseError {}

@Injectable()
export class HidratacaoService {
  private readonly logger = new Logger(HidratacaoService.name);

  constructor(
    @Inject(HidratacaoRepository) private readonly repository: HidratacaoRepository,
    @Inject(CnpjWsClient) private readonly client: CnpjWsClient,
  ) {}

  async hidratar(input: HidratacaoInput): Promise<RelatorioHidratacao> {
    const municipalityId = await this.findMunicipioLicenciado(input.codigoIbge);
    if (!input.confirmar) {
      return this.simular(input.codigoIbge);
    }

    const relatorio = relatorioVazio(true);
    relatorio.sincronizacaoId = await this.repository.createSincronizacao(municipalityId);
    try {
      const listagem = await this.client.listarCnpjs(input.codigoIbge);
      relatorio.totalCnpjs = listagem.cnpjs.length;
      relatorio.paginas = listagem.paginas;
      relatorio.estimativaConsultas = listagem.cnpjs.length;
      await this.gravarEmpresas(listagem.cnpjs, relatorio);
      await this.finalizar(relatorio, STATUS_SINCRONIZACAO.CONCLUIDA, input.arquivoErros);
      return relatorio;
    } catch (erro) {
      // 401/403, limite esgotado ou falha do banco: aborta e registra a falha.
      await this.finalizar(relatorio, STATUS_SINCRONIZACAO.FALHOU, input.arquivoErros);
      throw erro;
    }
  }

  // Recusa município inexistente ou não licenciado antes de chamar o cnpj.ws.
  private async findMunicipioLicenciado(codigoIbge: string): Promise<string> {
    const municipio = await this.repository.findMunicipioByCodigoIbge(codigoIbge);
    if (!municipio) {
      throw new NotFoundError(`Município ${codigoIbge} não cadastrado.`);
    }
    if (!municipio.licenciado) {
      throw new ForbiddenError(`Município ${codigoIbge} não é licenciado.`);
    }
    return municipio.id;
  }

  private async simular(codigoIbge: string): Promise<RelatorioHidratacao> {
    const listagem = await this.client.listarCnpjs(codigoIbge);
    return {
      ...relatorioVazio(false),
      totalCnpjs: listagem.cnpjs.length,
      paginas: listagem.paginas,
      estimativaConsultas: listagem.cnpjs.length,
    };
  }

  private async gravarEmpresas(cnpjs: string[], relatorio: RelatorioHidratacao): Promise<void> {
    const municipios = new Map<string, string | null>();

    for (const [indice, cnpj] of cnpjs.entries()) {
      try {
        const mapped = await this.consultarEmpresa(cnpj);
        const municipalityId = await this.resolverMunicipio(mapped, municipios);
        await this.repository.upsertCompany(mapped, municipalityId, new Date());
        relatorio.gravados += 1;
        relatorio.semMunicipio += municipalityId === null ? 1 : 0;
      } catch (erro) {
        if (!isErroDaEmpresa(erro)) {
          throw erro;
        }
        // 404 ou resposta inválida de uma empresa: registra e segue com as outras.
        this.logger.warn(`CNPJ ${cnpj} não gravado: ${erro.message}`);
        relatorio.erros += 1;
        relatorio.cnpjsComErro.push(cnpj);
      }
      if ((indice + 1) % INTERVALO_LOG_PROGRESSO === 0) {
        this.logger.log(`Hidratação: ${indice + 1} de ${cnpjs.length} CNPJs processados.`);
      }
    }
  }

  private async consultarEmpresa(cnpj: string): Promise<MappedCompany> {
    const resposta = await this.client.consultarCnpj(cnpj);
    try {
      return mapCnpjWsResponse(resposta);
    } catch (erro) {
      throw new CnpjWsMappingError(`Resposta do CNPJ ${cnpj} fora do formato esperado.`, {
        cause: erro,
      });
    }
  }

  // Busca o município da empresa pelo código IBGE, com cache para evitar uma consulta
  // por empresa.
  private async resolverMunicipio(
    mapped: MappedCompany,
    cache: Map<string, string | null>,
  ): Promise<string | null> {
    const { codigoIbge } = mapped;
    if (codigoIbge === null) {
      return null;
    }
    if (!cache.has(codigoIbge)) {
      cache.set(codigoIbge, await this.repository.findMunicipioIdByCodigoIbge(codigoIbge));
    }
    return cache.get(codigoIbge) ?? null;
  }

  private async finalizar(
    relatorio: RelatorioHidratacao,
    status: typeof STATUS_SINCRONIZACAO.CONCLUIDA | typeof STATUS_SINCRONIZACAO.FALHOU,
    arquivoErros: string | undefined,
  ): Promise<void> {
    if (arquivoErros) {
      await gravarArquivoErros(arquivoErros, relatorio.cnpjsComErro);
    }
    if (relatorio.sincronizacaoId) {
      await this.repository.finishSincronizacao(relatorio.sincronizacaoId, status, {
        totalCnpjs: relatorio.totalCnpjs,
        gravados: relatorio.gravados,
        erros: relatorio.erros,
      });
    }
  }
}

function relatorioVazio(confirmado: boolean): RelatorioHidratacao {
  return {
    confirmado,
    totalCnpjs: 0,
    paginas: 0,
    estimativaConsultas: 0,
    gravados: 0,
    erros: 0,
    semMunicipio: 0,
    cnpjsComErro: [],
    sincronizacaoId: null,
  };
}

function isErroDaEmpresa(erro: unknown): erro is Error {
  return (
    erro instanceof CnpjWsNotFoundError ||
    erro instanceof CnpjWsHttpError ||
    erro instanceof CnpjWsResponseError
  );
}

// Sobrescreve o arquivo a cada execução, para não misturar erros de execuções antigas.
async function gravarArquivoErros(caminho: string, cnpjs: string[]): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, cnpjs.map((cnpj) => `${cnpj}\n`).join(""), "utf8");
}
