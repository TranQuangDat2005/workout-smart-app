# Intelligent PT & Nutrition — Orchestration checkpoint

**Branch**: `feature/intelligent-pt-nutrition`  
**Updated**: 2026-11-21  
**Current gate**: Gate C — plan/tasks drafted; implementation not started

## Coordinator status

- Tay Cho ChatGPT portable was launched and its official diagnostics reported browser-only mode, authenticated browser, healthy proxy and active subagent support.
- Five Web-model audit agents were spawned: repository/spec, UX, workout/PT, nutrition/pantry and LLM security.
- The compatibility transport could spawn agents but could not wait for them after a context handoff. The coordinator retried transient disconnects five times, then degraded safely to the evidence already collected; no duplicate agents were spawned.
- Master instruction: [master-prompt-intelligent-pt.md](./master-prompt-intelligent-pt.md).

## Gate A evidence

| Check | Result |
|---|---|
| Git | Working branch is `feature/intelligent-pt-nutrition`, based on `develop`. No commit/merge/finish performed. |
| Stack reality | Repository already contains Spring Boot/React implementation and tests; the old “SPEC only/no code” guidance is stale. |
| TypeScript | `tsc --noEmit --incremental false` passed. |
| ESLint | Passed. |
| Jest | Could not complete in coordinator transport: Windows temp write returned `EPERM`; subsequent workspace-TEMP retry was mangled by Web transport. Classified as environment blocker, not a product test failure. |
| Backend | Existing Surefire/JaCoCo artifacts found; Java/Maven were not available on coordinator PATH and no backend wrapper was found. Needs local toolchain verification before implementation merge. |
| Protected artifacts | `.env.docker`, `.dotnet-local/`, `.nuget-local/` and ASP.NET directories were not read, edited, staged or deleted. |

## Conflict matrix and decisions

| Conflict | Evidence | Decision | State |
|---|---|---|---|
| “No AI/ML” vs owner request | Constitution 2.3.0 and General Spec excluded AI; owner explicitly requested BYOK LLM. | Constitution 3.0.0 allows optional guarded LLM. Rule Engine and deterministic validators remain canonical. | Resolved in spec |
| TDEE percentages vs fixed offsets | General/feature 002 used percentages; constitution/code use `maintain`, ±300, ±500 kcal. | Fixed offsets are canonical; percentage wording removed from affected specs. | Resolved |
| Project “SPEC only” vs code | Hundreds of Java/TS/test/migration files exist. | Treat current code as baseline; do not generate a replacement skeleton. | Recorded; AGENTS owner-sync pending |
| Backend stack vs ASP.NET artifacts | Constitution mandates Spring Boot; untracked ASP.NET artifacts came from another branch. | Preserve but exclude them; feature 020 targets Spring Boot/React. | Resolved |
| Workout-set sync key | Canonical key includes `session_exercise_id`; legacy fallback lacks snapshot. | Keep canonical key and documented legacy fallback. | No change |
| Meal retention | Constitution/code use 14 days. | Keep 14-day details then daily summary. | No change |
| Feature numbering | Existing specs end at 017; brainstorm reserves 018 and code/migration references 019. | Use `020-intelligent-pt-nutrition` to avoid semantic collision. | Resolved |

## Architecture decisions

1. LLM is optional augmentation, never a dependency for Today, tracking, TDEE, pantry or deterministic plans.
2. OpenAI-compatible adapter is the first provider contract; provider abstraction permits later adapters without changing domain services.
3. Secret handling is server-only encryption with fingerprint-only responses; no plaintext in browser storage/logs.
4. All LLM outputs require JSON Schema validation plus deterministic workout/nutrition/safety validation.
5. Retry only transient timeout/429/5xx with bounded backoff and circuit breaker; deterministic failures immediately fallback.
6. Pantry consumption uses idempotency and optimistic locking; inventory changes occur only after explicit “đã nấu/đã ăn” confirmation.

## Gate status

- [x] Gate A — baseline/audit and conflict decisions
- [x] Gate B — constitution, General Spec and feature specification drafted
- [x] Gate C — research, model, contract, plan, quickstart, checklist and tasks drafted
- [ ] Independent cross-review of Gate B/C
- [ ] Gate D — implementation
- [ ] Gate E — full build/test/security/UX verification

## Blockers before implementation

- Independent reviewer must approve feature 020 artifacts.
- Product owner should sync stale `AGENTS.md` governance text in a dedicated review because this branch does not silently edit its own operating instructions.
- Java 17/Maven and a writable Jest temp directory must be available for reproducible full verification.
- A deployment master encryption key design/value is required at runtime, but tests must use an injected test cipher and never a real credential.

