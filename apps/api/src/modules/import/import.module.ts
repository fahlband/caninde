// Importação de empresas (ADR-0005): a carga genérica (CargaEmpresasService) e os
// adaptadores de FonteEmpresas. O seed fictício roda pelo `db:seed`; o cnpj.ws, pelo
// `hidratar`. O token do cnpj.ws vem de CNPJWS_TOKEN; sem ele, a API sobe e só a
// hidratação falha.
import { Module } from "@nestjs/common";
import { CargaEmpresasService } from "./carga-empresas.service.js";
import { CnpjWsClient } from "./cnpjws/cnpjws.client.js";
import { HidratacaoRepository } from "./hidratacao.repository.js";
import { HidratacaoService } from "./hidratacao.service.js";

@Module({
  providers: [
    HidratacaoRepository,
    CargaEmpresasService,
    HidratacaoService,
    {
      provide: CnpjWsClient,
      useFactory: (): CnpjWsClient => new CnpjWsClient({ token: process.env.CNPJWS_TOKEN ?? "" }),
    },
  ],
  exports: [CargaEmpresasService, HidratacaoService],
})
export class ImportModule {}
