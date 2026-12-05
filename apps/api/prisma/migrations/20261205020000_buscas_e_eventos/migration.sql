-- HU-02.4: buscas e eventos anônimos para o painel (HU-20). Nenhuma coluna identifica
-- o consumidor. As constraints CHECK, ao final, não são expressas no schema.prisma.
-- CreateTable
CREATE TABLE "searches" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "municipality_id" UUID NOT NULL,
    "texto" TEXT NOT NULL,
    "origem" VARCHAR(10) NOT NULL,
    "intencao" TEXT,
    "segmento_id" UUID,
    "filtros" JSONB NOT NULL DEFAULT '{}',
    "resultados_total" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "searches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "municipality_id" UUID NOT NULL,
    "tipo" VARCHAR(30) NOT NULL,
    "company_id" UUID,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "searches_municipality_id_criado_em_idx" ON "searches"("municipality_id", "criado_em");

-- CreateIndex
CREATE INDEX "searches_segmento_id_idx" ON "searches"("segmento_id");

-- CreateIndex
CREATE INDEX "events_municipality_id_criado_em_idx" ON "events"("municipality_id", "criado_em");

-- CreateIndex
CREATE INDEX "events_company_id_idx" ON "events"("company_id");

-- AddForeignKey
ALTER TABLE "searches" ADD CONSTRAINT "searches_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "searches" ADD CONSTRAINT "searches_segmento_id_fkey" FOREIGN KEY ("segmento_id") REFERENCES "segments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_municipality_id_fkey" FOREIGN KEY ("municipality_id") REFERENCES "municipalities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- O texto da busca tem no máximo 500 caracteres.
ALTER TABLE "searches" ADD CONSTRAINT "searches_texto_check" CHECK (char_length("texto") <= 500);

ALTER TABLE "searches" ADD CONSTRAINT "searches_origem_check" CHECK ("origem" IN ('TEXTO', 'VOZ'));

ALTER TABLE "searches" ADD CONSTRAINT "searches_resultados_total_check" CHECK ("resultados_total" >= 0);

ALTER TABLE "events" ADD CONSTRAINT "events_tipo_check" CHECK (
    "tipo" IN ('BUSCA', 'VISUALIZACAO_EMPRESA', 'CLIQUE_ROTA', 'CLIQUE_WHATSAPP', 'CLIQUE_LIGAR')
);
