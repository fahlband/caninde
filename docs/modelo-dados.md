# Modelo de dados

<!-- Gerado por `pnpm --filter @caninde/api db:erd` a partir de apps/api/prisma/schema.prisma. Não edite à mão. -->

Tabelas do PostgreSQL e as chaves estrangeiras entre elas. Constraints CHECK e índices ficam nas migrações em `apps/api/prisma/migrations/`.

```mermaid
erDiagram
    municipalities {
        uuid id PK
        char codigo_ibge UK
        text nome
        char uf
        boolean licenciado
        timestamptz created_at
        timestamptz updated_at
    }
    companies {
        uuid id PK
        char cnpj UK
        uuid municipality_id FK
        text razao_social
        text nome_fantasia
        varchar tipo
        varchar situacao_cadastral
        date data_situacao_cadastral
        boolean ativa
        boolean mei_optante
        text tipo_logradouro
        text logradouro
        text numero
        text complemento
        text bairro
        char cep
        text cidade_nome
        char estado_sigla
        varchar telefone_1
        varchar telefone_2
        text email
        text responsavel_qualificacao
        geography localizacao
        jsonb dados_api
        timestamptz atualizado_em_fonte
        timestamptz sincronizado_em
        timestamptz created_at
        timestamptz updated_at
    }
    company_cnaes {
        uuid company_id PK, FK
        varchar codigo PK
        text descricao
        boolean principal
    }
    sincronizacoes {
        uuid id PK
        uuid municipality_id FK
        varchar tipo
        varchar fonte
        varchar status
        integer total_cnpjs
        integer gravados
        integer erros
        timestamptz iniciado_em
        timestamptz concluido_em
    }
    users {
        uuid id PK
        text email UK
        timestamptz created_at
    }
    profiles {
        uuid user_id PK, FK
        varchar papel
        uuid municipality_id FK
        uuid company_id FK
    }
    segments {
        uuid id PK
        text slug UK
        text nome UK
        jsonb cnaes
        smallint ordem
        timestamptz created_at
        timestamptz updated_at
    }
    company_profiles {
        uuid company_id PK, FK
        varchar descricao_curta
        text descricao
        varchar whatsapp
        text site
        text instagram
        jsonb horarios
        boolean opt_in_publico
        timestamptz opt_in_em
        uuid atualizado_por FK
        timestamptz updated_at
    }
    searches {
        uuid id PK
        uuid municipality_id FK
        text texto
        varchar origem
        text intencao
        uuid segmento_id FK
        jsonb filtros
        integer resultados_total
        timestamptz criado_em
    }
    events {
        uuid id PK
        uuid municipality_id FK
        varchar tipo
        uuid company_id FK
        jsonb payload
        timestamptz criado_em
    }

    municipalities |o--o{ companies : "municipality_id"
    companies ||--o{ company_cnaes : "company_id"
    municipalities ||--o{ sincronizacoes : "municipality_id"
    users ||--o| profiles : "user_id"
    municipalities |o--o{ profiles : "municipality_id"
    companies |o--o{ profiles : "company_id"
    companies ||--o| company_profiles : "company_id"
    users |o--o{ company_profiles : "atualizado_por"
    municipalities ||--o{ searches : "municipality_id"
    segments |o--o{ searches : "segmento_id"
    municipalities ||--o{ events : "municipality_id"
    companies |o--o{ events : "company_id"
```
