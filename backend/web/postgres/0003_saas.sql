ALTER TABLE account ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN daily_limit INTEGER CHECK (daily_limit BETWEEN 0 AND 1000000),
  ADD COLUMN joined_at TIMESTAMPTZ;
ALTER TABLE account ALTER COLUMN joined_at SET DEFAULT now();

CREATE TABLE ai_service (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  endpoint TEXT,
  models TEXT[] NOT NULL CHECK (cardinality(models) BETWEEN 1 AND 50),
  enabled BOOLEAN NOT NULL DEFAULT true,
  sealed TEXT
);
INSERT INTO ai_service(id,name,models) VALUES
  ('gemini','Google Gemini',ARRAY['gemini-3.1-flash-lite']),
  ('groq','Groq',ARRAY['openai/gpt-oss-20b']),
  ('openai','OpenAI',ARRAY['gpt-5-mini']),
  ('openrouter','OpenRouter',ARRAY['openai/gpt-oss-20b']);
CREATE TABLE ai_policy (
  singleton BOOLEAN PRIMARY KEY DEFAULT true CHECK(singleton),
  per_member INTEGER NOT NULL DEFAULT 20 CHECK (per_member BETWEEN 0 AND 1000000),
  per_day INTEGER NOT NULL DEFAULT 200 CHECK (per_day BETWEEN 0 AND 1000000),
  service TEXT REFERENCES ai_service(id),
  model TEXT,
  revision INTEGER NOT NULL DEFAULT 1
);
INSERT INTO ai_policy(singleton) VALUES (true);
