// Carga de empresas de um município a partir de qualquer FonteEmpresas (ADR-0005).
// Regras comuns a todas as fontes: só município licenciado, upsert por CNPJ, perfil da
// empresa intocado e um registro por execução em `sincronizacoes`.
// Sem `confirmar`, só pede a estimativa à fonte, sem gravar nada.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { HidratarArgs } from "@caninde/shared";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { ForbiddenError, NotFoundError } from "../../common/errors/index.js";
import type { EmpresaImportada } from "./fonte/empresa-importada.js";
import type { FonteEmpresas, LeituraFonte } from "./fonte/fonte-empresas.js";
import { HidratacaoRepository, STATUS_SINCRONIZACAO } from "./hidratacao.repository.js";

const INTERVALO_LOG_PROGRESSO = 100;

export interface CargaInput extends HidratarArgs {
  // Onde gravar os CNPJs com erro, um por linha. Sem valor, não grava arquivo.
  arquivoErros?: string;
}

export interface RelatorioCarga {
  fonte: string;
  confirmado: boolean;
  totalCnpjs: number;
  paginas: number;
  // Só na simulação: chamadas pagas ou sujeitas a cota. Zero para fontes locais.
  estimativaConsultas: number;
  gravados: number;
  erros: number;
  // Empresas gravadas cujo código IBGE não está em municipalities.
  semMunicipio: number;
  cnpjsComErro: string[];
  sincronizacaoId: string | null;
}

@Injectable()
export class CargaEmpresasService {
  private readonly logger = new Logger(CargaEmpresasService.name);

  constructor(@Inject(HidratacaoRepository) private readonly repository: HidratacaoRepository) {}

  async carregar(fonte: FonteEmpresas, input: CargaInput): Promise<RelatorioCarga> {
    const municipalityId = await this.findMunicipioLicenciado(input.codigoIbge);
    if (!input.confirmar) {
      return this.simular(fonte, input.codigoIbge);
    }

    const relatorio = relatorioVazio(fonte.nome, true);
    relatorio.sincronizacaoId = await this.repository.createSincronizacao(
      municipalityId,
      fonte.nome,
    );
    try {
      const leitura = await fonte.ler(input.codigoIbge);
      relatorio.paginas = leitura.paginas;
      const lidos = await this.gravarEmpresas(leitura.registros, leitura.total, relatorio);
      relatorio.totalCnpjs = leitura.total ?? lidos;
      await this.finalizar(relatorio, STATUS_SINCRONIZACAO.CONCLUIDA, input.arquivoErros);
      return relatorio;
    } catch (erro) {
      // Erro fatal da fonte (credencial, cota, arquivo ilegível) ou do banco: aborta e
      // registra a falha.
      await this.finalizar(relatorio, STATUS_SINCRONIZACAO.FALHOU, input.arquivoErros);
      throw erro;
    }
  }

  // Recusa município inexistente ou não licenciado antes de ler a fonte.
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

  private async simular(fonte: FonteEmpresas, codigoIbge: string): Promise<RelatorioCarga> {
    const estimativa = await fonte.estimar(codigoIbge);
    return {
      ...relatorioVazio(fonte.nome, false),
      totalCnpjs: estimativa.total ?? 0,
      paginas: estimativa.paginas,
      estimativaConsultas: estimativa.consultas,
    };
  }

  // Devolve quantos registros foram lidos, para fontes que não informam o total.
  private async gravarEmpresas(
    registros: LeituraFonte["registros"],
    total: number | null,
    relatorio: RelatorioCarga,
  ): Promise<number> {
    const municipios = new Map<string, string | null>();
    let lidos = 0;

    for await (const registro of registros) {
      lidos += 1;
      if (registro.ok) {
        const municipalityId = await this.resolverMunicipio(registro.empresa, municipios);
        await this.repository.upsertCompany(registro.empresa, municipalityId, new Date());
        relatorio.gravados += 1;
        relatorio.semMunicipio += municipalityId === null ? 1 : 0;
      } else {
        this.logger.warn(`CNPJ ${registro.cnpj} não gravado: ${registro.motivo}`);
        relatorio.erros += 1;
        relatorio.cnpjsComErro.push(registro.cnpj);
      }
      if (lidos % INTERVALO_LOG_PROGRESSO === 0) {
        this.logger.log(`Carga (${relatorio.fonte}): ${lidos} de ${total ?? "?"} CNPJs lidos.`);
      }
    }
    return lidos;
  }

  // Busca o município da empresa pelo código IBGE, com cache para evitar uma consulta
  // por empresa.
  private async resolverMunicipio(
    empresa: EmpresaImportada,
    cache: Map<string, string | null>,
  ): Promise<string | null> {
    const { codigoIbge } = empresa;
    if (codigoIbge === null) {
      return null;
    }
    if (!cache.has(codigoIbge)) {
      cache.set(codigoIbge, await this.repository.findMunicipioIdByCodigoIbge(codigoIbge));
    }
    return cache.get(codigoIbge) ?? null;
  }

  private async finalizar(
    relatorio: RelatorioCarga,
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

function relatorioVazio(fonte: string, confirmado: boolean): RelatorioCarga {
  return {
    fonte,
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

// Sobrescreve o arquivo a cada execução, para não misturar erros de execuções antigas.
async function gravarArquivoErros(caminho: string, cnpjs: string[]): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true });
  await writeFile(caminho, cnpjs.map((cnpj) => `${cnpj}\n`).join(""), "utf8");
}
