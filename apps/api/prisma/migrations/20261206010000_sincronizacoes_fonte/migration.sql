-- HU-02.7 (ADR-0005): registra qual adaptador de FonteEmpresas gerou cada execução.
-- As linhas existentes vieram do cnpj.ws (HU-02.6). O default só preenche essas linhas
-- e sai em seguida: toda nova execução informa a fonte.
-- AlterTable
ALTER TABLE "sincronizacoes" ADD COLUMN "fonte" VARCHAR(30) NOT NULL DEFAULT 'cnpjws';
ALTER TABLE "sincronizacoes" ALTER COLUMN "fonte" DROP DEFAULT;
