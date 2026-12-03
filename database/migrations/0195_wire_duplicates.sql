CREATE TABLE IF NOT EXISTS wire_duplicates (
  article_id text PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  canonical_article_id text NOT NULL REFERENCES articles(id) ON DELETE CASCADE,
  similarity numeric(5, 4) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
