# Domínio

## Glossário

- **Município licenciado**: `municipalities.licenciado = true`. Só esses recebem carga de empresas e aparecem no app. Piloto: São Cristóvão/SE.
- **Empresa**: um CNPJ vinculado a um município pelo código IBGE. Guarda todas as situações cadastrais (ativa, suspensa, inapta, baixada, nula), com uma flag de ativa. O filtro de exibição fica na busca, não na carga.
- **Perfil da empresa** (`company_profiles`): dados que a própria empresa preenche (serviços, horários, faixa de preço, WhatsApp, fotos). A carga de empresas, de qualquer fonte, **nunca** altera o perfil.
- **Reivindicação**: a empresa encontra o próprio CNPJ e prova ser dona (código por e-mail/SMS). Cada empresa tem no máximo um dono verificado.
- **Opt-in (LGPD)**: a empresa só aparece na busca depois de confirmar o perfil e aceitar os termos.
- **Segmento**: classificação por CNAE (JSONB em `segments`). O MVP tem 3 segmentos.
- **Sincronização** (`sincronizacoes`): o registro de cada execução da carga, com os totais.
- **Busca e evento**: são registrados de forma anônima, sem dado pessoal, para o painel da prefeitura.

## Papéis

`platform_admin`, `gestor` (prefeitura, limitado ao próprio município), `empresa` e `consumidor`. O consumidor busca sem login. O Envoy e o OPA (`infra/opa/authz.rego`) aplicam os papéis por rota, e o service verifica propriedade e município.

## Decisões de escopo

- **A fonte de dados não está definida** e pode variar por município: arquivo da própria prefeitura, ferramenta de big data ou o cnpj.ws. Toda fonte entra por um adaptador da porta `FonteEmpresas` (ADR-0005). Em desenvolvimento, testes e staging, a fonte é o seed fictício (`db:seed`).
- **Fonte** (`sincronizacoes.fonte`): o adaptador que gerou a execução (`seed`, `cnpjws`, ...).
- Se a fonte for o cnpj.ws, o volume da carga é limitado pela cota mensal do plano. Por isso a frequência fica no cron (HU-07).
- Busca por IA: o LLM só converte o pedido em um schema de filtros. Os resultados vêm **sempre** do banco, e a IA nunca inventa empresas (HU-17.5).
