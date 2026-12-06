// Hidratação de um município pelo cnpj.ws (HU-02.6): a carga genérica (ADR-0005) com o
// adaptador CnpjWsFonte. Usada pelo comando `hidratar` e, se o cnpj.ws for a fonte do
// município, pela atualização periódica (HU-07).
import { Inject, Injectable } from "@nestjs/common";
import {
  CargaEmpresasService,
  type CargaInput,
  type RelatorioCarga,
} from "./carga-empresas.service.js";
import { CnpjWsClient } from "./cnpjws/cnpjws.client.js";
import { CnpjWsFonte } from "./cnpjws/cnpjws.fonte.js";
import { HidratacaoRepository } from "./hidratacao.repository.js";

export type HidratacaoInput = CargaInput;
export type RelatorioHidratacao = RelatorioCarga;

@Injectable()
export class HidratacaoService {
  private readonly carga: CargaEmpresasService;
  private readonly fonte: CnpjWsFonte;

  constructor(
    @Inject(HidratacaoRepository) repository: HidratacaoRepository,
    @Inject(CnpjWsClient) client: CnpjWsClient,
  ) {
    this.carga = new CargaEmpresasService(repository);
    this.fonte = new CnpjWsFonte(client);
  }

  async hidratar(input: HidratacaoInput): Promise<RelatorioHidratacao> {
    return this.carga.carregar(this.fonte, input);
  }
}
