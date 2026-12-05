-- HU-02.3: segmentos do MVP. São dados de referência e entram por migração, não pelo seed,
-- para existirem em todo ambiente. ON CONFLICT torna a carga idempotente.
INSERT INTO "segments" ("slug", "nome", "cnaes", "ordem") VALUES
    ('lavagem-veiculos', 'Lavagem e polimento de veículos', '["4520005"]', 1),  -- CNAE 4520-0/05
    ('odontologia', 'Odontologia', '["8630504"]', 2),                           -- CNAE 8630-5/04
    ('limpeza-predios-domicilios', 'Limpeza de prédios e domicílios', '["8121400"]', 3)  -- CNAE 8121-4/00
ON CONFLICT ("slug") DO NOTHING;
