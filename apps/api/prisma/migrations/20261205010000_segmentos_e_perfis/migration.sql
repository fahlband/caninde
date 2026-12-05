-- HU-02.3: tabela de segmentos (CNAEs em JSONB) e perfil da empresa, separado dos dados da Receita.
-- As constraints CHECK, ao final, não são expressas no schema.prisma.
-- CreateTable
CREATE TABLE "segments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "cnaes" JSONB NOT NULL,
    "ordem" SMALLINT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "company_profiles" (
    "company_id" UUID NOT NULL,
    "descricao_curta" VARCHAR(160),
    "descricao" TEXT,
    "whatsapp" VARCHAR(20),
    "site" TEXT,
    "instagram" TEXT,
    "horarios" JSONB,
    "opt_in_publico" BOOLEAN NOT NULL DEFAULT false,
    "opt_in_em" TIMESTAMPTZ(6),
    "atualizado_por" UUID,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "company_profiles_pkey" PRIMARY KEY ("company_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "segments_slug_key" ON "segments"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "segments_nome_key" ON "segments"("nome");

-- CreateIndex
CREATE INDEX "company_profiles_atualizado_por_idx" ON "company_profiles"("atualizado_por");

-- AddForeignKey
ALTER TABLE "company_profiles" ADD CONSTRAINT "company_profiles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "company_profiles" ADD CONSTRAINT "company_profiles_atualizado_por_fkey" FOREIGN KEY ("atualizado_por") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- cnaes é um array não vazio de códigos com 7 dígitos (ex.: "4520005").
ALTER TABLE "segments" ADD CONSTRAINT "segments_cnaes_check" CHECK (
    jsonb_typeof("cnaes") = 'array'
    AND jsonb_array_length("cnaes") > 0
    AND NOT jsonb_path_exists("cnaes", '$[*] ? (@.type() != "string" || !(@ like_regex "^[0-9]{7}$"))')
);

-- Opt-in público exige o registro de quando foi aceito (LGPD).
ALTER TABLE "company_profiles" ADD CONSTRAINT "company_profiles_opt_in_em_check" CHECK (
    NOT "opt_in_publico" OR "opt_in_em" IS NOT NULL
);
