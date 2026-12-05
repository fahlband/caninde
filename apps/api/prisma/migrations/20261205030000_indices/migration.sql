-- HU-02.5: índices das listagens por município, CNAE, bairro e localização.
-- Já existem e não são recriados aqui: companies(cnpj) único, company_cnaes(codigo)
-- e searches(municipality_id, criado_em).

-- O índice (municipality_id, bairro) também atende consultas só por municipality_id,
-- então o índice simples fica redundante.
-- DropIndex
DROP INDEX "companies_municipality_id_idx";

-- CreateIndex
CREATE INDEX "companies_municipality_id_bairro_idx" ON "companies"("municipality_id", "bairro");

-- Parcial: a listagem pública só mostra empresas ativas.
-- CreateIndex
CREATE INDEX "companies_municipality_id_ativa_idx" ON "companies"("municipality_id") WHERE (ativa);

-- GIST na coluna geography, para ST_DWithin (HU-14).
-- CreateIndex
CREATE INDEX "companies_localizacao_idx" ON "companies" USING GIST ("localizacao");

-- CreateIndex
CREATE INDEX "events_municipality_id_tipo_criado_em_idx" ON "events"("municipality_id", "tipo", "criado_em");

-- CreateIndex
CREATE INDEX "profiles_municipality_id_idx" ON "profiles"("municipality_id");
