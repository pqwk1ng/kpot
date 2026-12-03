CREATE TABLE IF NOT EXISTS wire_holds (
  article_id text PRIMARY KEY REFERENCES articles(id) ON DELETE CASCADE,
  reason text NOT NULL,
  detail jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
