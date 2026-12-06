# ADR-0005: Fonte de dados de empresas desacoplada por porta de importação

- Status: aceito
- Data: 2026-12-06
- Decisores: equipe de desenvolvimento

## Contexto e Declaração do Problema

A carga de empresas foi escrita direto sobre a API Comercial do cnpj.ws (HU-02.6), e o plano colocava a integração antes de qualquer tela. Não há garantia de que o cnpj.ws seja a fonte final: cada prefeitura pode entregar os dados diretamente (arquivo próprio) ou por uma ferramenta de big data, em formatos diferentes. Além disso, desenvolver e testar contra uma API paga, com cota e dados reais (sócios, telefones), atrasa a experiência do usuário e expõe dados pessoais sem necessidade.

## Direcionadores da Decisão

- Trocar ou somar fontes por município sem mexer nas regras de carga
- Desenvolver e testar sem token, sem cota e sem dados pessoais reais (LGPD)
- Ter dados navegáveis cedo, para validar a busca e as telas antes da fonte real
- Manter a importação em streaming

## Opções Consideradas

- Manter o cnpj.ws acoplado ao `HidratacaoService`
- Porta `FonteEmpresas` com formato canônico e um adaptador por fonte
- ETL externo que grava direto nas tabelas

## Resultado da Decisão

Opção escolhida: "Porta `FonteEmpresas`", porque isola o formato de cada fonte num adaptador e mantém num só lugar as regras de carga: município licenciado, upsert por CNPJ, perfil intocado e registro em `sincronizacoes`. O ETL externo foi descartado por duplicar essas regras fora da API.

```mermaid
flowchart LR
  S[Seed fictício] --> P
  W[cnpj.ws] --> P
  R[Arquivo da prefeitura / big data] --> P
  P["FonteEmpresas<br/>(EmpresaImportada)"] --> C[CargaEmpresasService]
  C --> DB[(companies<br/>company_cnaes<br/>sincronizacoes)]
```

- A porta fica em `apps/api/src/modules/import/fonte/`. A fonte entrega registros `EmpresaImportada` em um `AsyncIterable`, sempre convertidos pelo próprio adaptador, e informa uma estimativa de custo para a simulação.
- Um erro em um registro vira item de erro, e a carga segue. Um erro fatal (credencial, cota, arquivo ilegível) aborta a carga e marca a sincronização como `FALHOU`.
- `sincronizacoes.fonte` registra qual adaptador gerou cada execução.
- Em desenvolvimento, nos testes e no staging, a fonte padrão é o seed fictício (`db:seed`): é determinístico e usa CNPJs válidos, e-mails em `example.com`, nenhum sócio, coordenadas e perfis com opt-in.
- O cnpj.ws continua como um adaptador entre outros. A fonte real de cada município é escolhida com a prefeitura e implementada como um novo adaptador.

### Consequências

- Positivas: telas e busca evoluem sem depender da fonte real. Uma nova fonte exige só um adaptador e o teste dele. Os ambientes de desenvolvimento ficam sem dados pessoais reais.
- Negativas: o formato canônico precisa cobrir a fonte mais pobre, e campos extras de cada fonte ficam só no JSON bruto (`dados_api`). Os dados fictícios não revelam problemas de qualidade da fonte real, que só aparecem quando o adaptador dela for escrito.
