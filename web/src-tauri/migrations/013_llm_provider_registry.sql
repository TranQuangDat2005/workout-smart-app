CREATE TABLE llm_providers (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL CHECK(kind IN ('openai','anthropic','gemini','openrouter','ollama','openai_compatible')),
    name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 80),
    base_url TEXT NOT NULL CHECK(length(base_url) BETWEEN 1 AND 2048),
    enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
    credential_required INTEGER NOT NULL DEFAULT 1 CHECK(credential_required IN (0,1)),
    custom_headers_json TEXT NOT NULL DEFAULT '{}',
    last_success_at_utc TEXT,
    last_error_code TEXT,
    created_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at_utc TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX idx_llm_providers_one_default
ON llm_providers(is_default) WHERE is_default = 1;

CREATE TABLE llm_models (
    provider_id TEXT NOT NULL REFERENCES llm_providers(id) ON DELETE CASCADE,
    model_id TEXT NOT NULL CHECK(length(model_id) BETWEEN 1 AND 200),
    display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 200),
    context_window INTEGER CHECK(context_window IS NULL OR context_window > 0),
    max_output_tokens INTEGER CHECK(max_output_tokens IS NULL OR max_output_tokens > 0),
    supports_tools INTEGER NOT NULL DEFAULT 1 CHECK(supports_tools IN (0,1)),
    supports_streaming INTEGER NOT NULL DEFAULT 1 CHECK(supports_streaming IN (0,1)),
    is_default INTEGER NOT NULL DEFAULT 0 CHECK(is_default IN (0,1)),
    source TEXT NOT NULL DEFAULT 'custom' CHECK(source IN ('builtin','discovered','custom')),
    PRIMARY KEY(provider_id, model_id)
);

CREATE UNIQUE INDEX idx_llm_models_one_default
ON llm_models(provider_id, is_default) WHERE is_default = 1;

INSERT INTO llm_providers(
    id, kind, name, base_url, enabled, is_default, credential_required,
    last_success_at_utc, last_error_code, created_at_utc, updated_at_utc
)
SELECT
    '00000000-0000-0000-0000-000000000001', 'openai', 'OpenAI',
    'https://api.openai.com/v1', enabled, 1, 1,
    last_success_at_utc, last_error_code, created_at_utc, updated_at_utc
FROM assistant_provider_settings WHERE provider_id = 'openai';

INSERT INTO llm_models(provider_id, model_id, display_name, context_window, max_output_tokens, is_default, source)
SELECT '00000000-0000-0000-0000-000000000001', model_id, model_id, NULL, NULL, 1, 'builtin'
FROM assistant_provider_settings WHERE provider_id = 'openai';

