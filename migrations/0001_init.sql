-- Métadonnées techniques uniquement : aucune donnée personnelle.
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
INSERT INTO app_meta (key,value) VALUES ('schema_version','1')
ON CONFLICT(key) DO NOTHING;
