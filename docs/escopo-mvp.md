# Escopo do MVP e base legal (LGPD)

- Status: **proposto**, aguarda aprovação do Product Owner (HU-04)
- Product Owner: Felipe Hsu
- Data: 2026-12-26
- Stack e arquitetura: [ADRs 0001 a 0005](adr/)

## Propósito

Ajudar o consumidor a encontrar empresas parceiras que prestam serviço no município. Dados de contabilidade e jurídico não são usados.

## Decisões

| Tema             | Decisão                                                                                                                                                |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Fonte de dados   | Definida por município, atrás da porta `FonteEmpresas` (ADR-0005). O cnpj.ws é uma das opções. A importação em lote da base da Receita foi descartada. |
| Cobertura        | Só municípios licenciados são carregados. Cada cidade é um cliente pago (white-label). Piloto: São Cristóvão/SE.                                       |
| Busca            | Roda só sobre o banco local. Nenhuma busca chama a fonte de empresas.                                                                                  |
| Atualização      | Por cron (`SYNC_CRON`), com frequência definida depois de estimar consultas e custo, dentro da cota da fonte (HU-07).                                  |
| Sócios           | Não são gravados.                                                                                                                                      |
| Buscas e eventos | Gravados sem identificação de usuário, mesmo com login.                                                                                                |
| Exibição         | Só aparece na busca a empresa ativa e com opt-in (perfil confirmado pela empresa).                                                                     |

A HU-04 citava o cnpj.ws como fonte única. O ADR-0005, posterior, mudou isso, e este documento segue o ADR.

## Dentro do MVP

- Três segmentos: lavagem e polimento de veículos, odontologia, e limpeza de prédios e domicílios (HU-06).
- Carga e atualização das empresas do município (HU-05, HU-07) e localização (HU-14).
- Login e papéis (HU-08, HU-09).
- Reivindicação pelo CNPJ, perfil, opt-in e gestão pela prefeitura (HU-10 a HU-13).
- Busca por texto, linguagem natural e voz, sem login (HU-15, HU-17 a HU-19, HU-21, HU-30).
- Lista, mapa e ficha da empresa (HU-22, HU-31).
- Registro anônimo de buscas e painel da prefeitura (HU-20, HU-24).
- Controle de custo da IA, API documentada, testes, documentação e aceite (HU-25 a HU-29).

## Pós-MVP

- Busca por sentido com embeddings e pgvector (HU-16).
- Vínculo com o Google Places / Meu Negócio: fotos, nota e horários (HU-23).

Item novo entra como Pós-MVP, salvo decisão do Product Owner registrada aqui.

## Base legal por tipo de dado

Proposta técnica, a validar por responsável jurídico. Artigos da [Lei 13.709/2018](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm).

| Dado                                                          | É dado pessoal?                                                                      | Base legal proposta                                                                                      | Condições                                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Dados públicos de CNPJ (`companies`, `company_cnaes`)         | Quando identificam uma pessoa natural, como nome, telefone, e-mail e endereço de MEI | Legítimo interesse (art. 7º, IX, e art. 10), respeitada a finalidade da publicação (art. 7º, §§ 3º e 7º) | Guardar só o necessário, não exibir sem opt-in, ocultar endereço de MEI (HU-12), atender oposição |
| Perfil com opt-in (`company_profiles`)                        | Quando identifica uma pessoa natural, como o WhatsApp do titular                     | Consentimento (art. 7º, I, e art. 8º)                                                                    | Provar o aceite e permitir revogação gratuita e fácil, que retira a empresa da busca              |
| Buscas e eventos de uso (`searches`, `events`)                | Não, enquanto forem anônimos (art. 12)                                               | Não se aplica a dado anonimizado                                                                         | Sem usuário, IP, CPF ou e-mail; tratar dado pessoal digitado no texto livre                       |
| Conta de usuário (`users`, `profiles`), não prevista na HU-04 | Sim                                                                                  | Execução de contrato (art. 7º, V)                                                                        | Só e-mail, papel e vínculo; excluir a conta a pedido                                              |

Os direitos do titular (art. 18) valem para todo dado pessoal acima.

## Revisão do cnpj.ws

Consulta às páginas públicas em 2026-12-26. Nenhum plano foi contratado.

| Item              | Situação                                                                                                                                                                                                                             |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plano Premium     | Obrigatório: a [pesquisa por município](https://docs.cnpj.ws/referencia-de-api/api-comercial/pesquisa-de-empresas) é exclusiva dele.                                                                                                 |
| Cota mensal       | **Valor não encontrado.** Toda requisição conta, inclusive 404 e consulta de consumo; só erro 5xx não conta. A cota não acumula.                                                                                                     |
| Custo             | **Preço do plano e custo por consulta não encontrados.** Acima da cota, o [site](https://www.cnpj.ws/) informa limite de 4 consultas por minuto.                                                                                     |
| Limite por minuto | A [documentação](https://docs.cnpj.ws/referencia-de-api/api-comercial/limitacoes) diz 500 por assinatura; o site diz 2.000. Usar 500.                                                                                                |
| Termos de uso     | **Impedimento.** A [cláusula nona](https://www.cnpj.ws/termos-de-uso) permite usar os dados "apenas para benefício próprio do usuário, não sendo permitida qualquer comercialização através de outros sites ou qualquer outro meio". |

O Caninde é vendido a prefeituras e exibe os dados a terceiros. **Não contratar nem carregar dados reais do cnpj.ws sem autorização escrita do fornecedor para esse uso.**

Estimativa por carga: para N empresas, cerca de N consultas mais N ÷ 100 páginas de pesquisa.

## Pendências

| Pendência                                                                                                                                                       | Responsável                | Bloqueia                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ------------------------ |
| Aprovar este escopo, pela aprovação do PR deste documento                                                                                                       | Felipe Hsu (Product Owner) | Fechamento da HU-04      |
| Confirmar os decisores dos ADRs 0001 a 0004 (Kaike e Felipe Hsu), pela aprovação do PR deste documento                                                          | Felipe Hsu                 | Fechamento da HU-04      |
| Obter do cnpj.ws cota, preço e autorização de uso por escrito                                                                                                   | A definir                  | Uso do cnpj.ws (HU-05.1) |
| Validar as bases legais, os prazos de retenção e os papéis de controlador e operador entre plataforma e prefeitura                                              | Responsável jurídico       | Carga de dados reais     |
| Remover os sócios de `dados_api`: o adaptador do cnpj.ws guarda a resposta completa, que inclui `socios`, contra a decisão acima. O seed fictício não é afetado | Desenvolvimento            | Carga real pelo cnpj.ws  |
| Registrar quem aceitou e a versão dos termos: hoje o banco guarda só `opt_in_publico` e `opt_in_em`                                                             | Desenvolvimento            | HU-10.4                  |
| Tratar dado pessoal digitado ou falado na busca, inclusive no envio a provedores de IA e de voz                                                                 | Desenvolvimento            | HU-17, HU-18 e HU-20     |
