// Adaptador FonteEmpresas da API Comercial do cnpj.ws (ADR-0005). Lista os CNPJs do
// município pela pesquisa paginada e consulta cada um. 404 ou resposta fora do formato
// viram erro do registro; 401/403 e limite esgotado são fatais e abortam a carga.
import type { EmpresaImportada } from "../fonte/empresa-importada.js";
import {
  type EstimativaFonte,
  type FonteEmpresas,
  type LeituraFonte,
  NOMES_FONTE,
  type RegistroFonte,
} from "../fonte/fonte-empresas.js";
import {
  type CnpjWsClient,
  CnpjWsHttpError,
  CnpjWsNotFoundError,
  CnpjWsResponseError,
} from "./cnpjws.client.js";
import { mapCnpjWsResponse } from "./cnpjws.mapper.js";

export class CnpjWsFonte implements FonteEmpresas {
  readonly nome = NOMES_FONTE.CNPJWS;

  constructor(private readonly client: CnpjWsClient) {}

  // Uma consulta /cnpj por CNPJ listado.
  async estimar(codigoIbge: string): Promise<EstimativaFonte> {
    const listagem = await this.client.listarCnpjs(codigoIbge);
    return {
      total: listagem.cnpjs.length,
      paginas: listagem.paginas,
      consultas: listagem.cnpjs.length,
    };
  }

  async ler(codigoIbge: string): Promise<LeituraFonte> {
    const listagem = await this.client.listarCnpjs(codigoIbge);
    return {
      total: listagem.cnpjs.length,
      paginas: listagem.paginas,
      registros: this.consultarTodos(listagem.cnpjs),
    };
  }

  private async *consultarTodos(cnpjs: string[]): AsyncGenerator<RegistroFonte> {
    for (const cnpj of cnpjs) {
      try {
        yield { ok: true, empresa: await this.consultar(cnpj) };
      } catch (erro) {
        if (!isErroDoRegistro(erro)) {
          throw erro;
        }
        yield { ok: false, cnpj, motivo: erro.message };
      }
    }
  }

  private async consultar(cnpj: string): Promise<EmpresaImportada> {
    const resposta = await this.client.consultarCnpj(cnpj);
    try {
      return mapCnpjWsResponse(resposta);
    } catch (erro) {
      throw new CnpjWsResponseError(`Resposta do CNPJ ${cnpj} fora do formato esperado.`, {
        cause: erro,
      });
    }
  }
}

function isErroDoRegistro(erro: unknown): erro is Error {
  return (
    erro instanceof CnpjWsNotFoundError ||
    erro instanceof CnpjWsHttpError ||
    erro instanceof CnpjWsResponseError
  );
}
