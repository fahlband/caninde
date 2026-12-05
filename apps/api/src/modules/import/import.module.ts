// Importação de empresas: hidratação pelo cnpj.ws (HU-02.6) e, depois, a atualização
// semanal (HU-07). O token vem de CNPJWS_TOKEN; sem ele, a API sobe e só a hidratação falha.
import { Module } from "@nestjs/common";
import { CnpjWsClient } from "./cnpjws/cnpjws.client.js";
import { HidratacaoRepository } from "./hidratacao.repository.js";
import { HidratacaoService } from "./hidratacao.service.js";

@Module({
  providers: [
    HidratacaoRepository,
    HidratacaoService,
    {
      provide: CnpjWsClient,
      useFactory: (): CnpjWsClient => new CnpjWsClient({ token: process.env.CNPJWS_TOKEN ?? "" }),
    },
  ],
  exports: [HidratacaoService],
})
export class ImportModule {}
