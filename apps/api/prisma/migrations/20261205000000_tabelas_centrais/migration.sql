-- HU-02.2: tabelas centrais do MVP (municípios, empresas e CNAEs, sincronizações, usuários e perfis).
-- As constraints CHECK, ao final, não são expressas no schema.prisma.
-- CreateTable
CREATE TABLE "municipalities" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "codigo_ibge" CHAR(7) NOT NULL,
    "nome" TEXT NOT NULL,
    "uf" CHAR(2) NOT NULL,
    "licenciado" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "municipalities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "cnpj" CHAR(14) NOT NULL,
    "municipality_id" UUID,
    "razao_social" TEXT,
    "nome_fantasia" TEXT,
    "tipo" VARCHAR(10),
    "situacao_cadastral" VARCHAR(20),
    "data_situacao_cadastral" DATE,
    "ativa" BOOLEAN NOT NULL DEFAULT false,
    "mei_optante" BOOLEAN NOT NULL DEFAULT false,
    "tipo_logradouro" TEXT,
    "logradouro" TEXT,
    "numero" TEXT,
    "complemento" TEXT,
    "bairro" TEXT,
    "cep" CHAR(8),
    "cidade_nome" TEXT,
    "estado_sigla" CHAR(2),
    "telefone_1" VARCHAR(15),
    "telefone_2" VARCHAR(15),
    "email" TEXT,
    "responsavel_qualificacao" TEXT,
    "localizacao" geography(Point, 4326),
    "dados_api" JSONB NOT NULL,
    "atualizado_em_fonte" TIMESTAMPTZ(6),
    "sincronizado_em" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_cnaes" (
    "company_id" UUID NOT NULL,
    "codigo" VARCHAR(7) NOT NULL,
    "descricao" TEXT,
    "principal" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "company_cnaes_pkey" PRIMARY KEY ("company_id","codigo")
);

-- CreateTable
CREATE TABLE "sincronizacoes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "municipality_id" UUID NOT NULL,
    "tipo" VARCHAR(20) NOT NULL,
    "status" VARCHAR(20) NOT NULL DEFAULT 'EM_ANDAMENTO',
    "total_cnpjs" INTEGER NOT NULL DEFAULT 0,
    "gravados" INTEGER NOT NULL DEFAULT 0,
    "erros" INTEGER NOT NULL DEFAULT 0,
    "iniciado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "sincronizacoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "user_id" UUID NOT NULL,
    "papel" VARCHAR(20) NOT NULL,
    "municipality_id" UUID,
    "company_id" UUID,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "municipalities_codigo_ibge_key" ON "municipalities"("codigo_ibge");

-- CreateIndex
CREATE UNIQUE INDEX "companies_cnpj_key" ON "companies"("cnpj");

-- CreateIndex
CREATE INDEX "companies_municipality_id_idx" ON "companies"("municipality_id");

-- CreateIndex
CREATE INDEX "company_cnaes_codigo_idx" ON "company_cnaes"("codigo");

-- CreateIndex
CREATE INDEX "sincronizacoes_municipality_id_idx" ON "sincronizacoes"("municipality_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_cnaes" ADD CONSTRAINT "company_cnaes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sincronizacoes" ADD CONSTRAINT "sincronizacoes_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Constraints CHECK: domínios de valores e formatos (só dígitos).
ALTER TABLE "municipalities"
    ADD CONSTRAINT "municipalities_codigo_ibge_check" CHECK ("codigo_ibge" ~ '^[0-9]{7}$'),
    ADD CONSTRAINT "municipalities_uf_check" CHECK ("uf" ~ '^[A-Z]{2}$');

ALTER TABLE "companies"
    ADD CONSTRAINT "companies_cnpj_check" CHECK ("cnpj" ~ '^[0-9]{14}$'),
    ADD CONSTRAINT "companies_tipo_check" CHECK ("tipo" IN ('MATRIZ', 'FILIAL')),
    ADD CONSTRAINT "companies_situacao_cadastral_check"
        CHECK ("situacao_cadastral" IN ('ATIVA', 'SUSPENSA', 'INAPTA', 'BAIXADA', 'NULA')),
    -- `ativa` é true só quando a situação cadastral é ATIVA.
    ADD CONSTRAINT "companies_ativa_check"
        CHECK ("ativa" = COALESCE("situacao_cadastral" = 'ATIVA', false)),
    ADD CONSTRAINT "companies_cep_check" CHECK ("cep" ~ '^[0-9]{8}$'),
    ADD CONSTRAINT "companies_telefone_1_check" CHECK ("telefone_1" ~ '^[0-9]+$'),
    ADD CONSTRAINT "companies_telefone_2_check" CHECK ("telefone_2" ~ '^[0-9]+$');

ALTER TABLE "company_cnaes"
    ADD CONSTRAINT "company_cnaes_codigo_check" CHECK ("codigo" ~ '^[0-9]{7}$');

ALTER TABLE "sincronizacoes"
    ADD CONSTRAINT "sincronizacoes_tipo_check" CHECK ("tipo" IN ('CARGA_INICIAL', 'SEMANAL')),
    ADD CONSTRAINT "sincronizacoes_status_check"
        CHECK ("status" IN ('EM_ANDAMENTO', 'CONCLUIDA', 'FALHOU')),
    ADD CONSTRAINT "sincronizacoes_contadores_check"
        CHECK ("total_cnpjs" >= 0 AND "gravados" >= 0 AND "erros" >= 0);

ALTER TABLE "profiles"
    ADD CONSTRAINT "profiles_papel_check"
        CHECK ("papel" IN ('ADMIN_PLATAFORMA', 'GESTOR_PREFEITURA', 'EMPRESA', 'CONSUMIDOR')),
    -- Gestor de prefeitura sempre pertence a um município.
    ADD CONSTRAINT "profiles_gestor_municipio_check"
        CHECK ("papel" <> 'GESTOR_PREFEITURA' OR "municipality_id" IS NOT NULL);
