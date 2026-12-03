CREATE TABLE IF NOT EXISTS title_translations (
  hash text PRIMARY KEY,
  source_lang text NOT NULL,
  target_lang text NOT NULL,
  source_text text NOT NULL,
  translated text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
