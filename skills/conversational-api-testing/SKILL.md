---
name: conversational-api-testing
description: Test HTTP APIs by conversation with the conversational-api-test-mcp server — run requests and flows declared in `.mcp/api/*.yaml`, import cURL / Postman / OpenAPI / Insomnia / HAR, switch environments, assert on responses (values, JSON Schema, snapshots), review an endpoint with the VANDER heuristic (Vander persona, BOLA and negative probes), score asserts by mutation, check contract drift against OpenAPI, export OpenAPI / Arazzo / Pact, mock the API, run flows in CI and evaluate LLM/RAG endpoints with pass rates. Use whenever the user wants to call, test, check, debug, review or evaluate an API endpoint, mentions `.mcp/api/`, `.env.mcp.local`, Vander or VANDER, pastes a curl command, a Postman collection or a HAR file, or says "run the login request", "is this endpoint solid?", "use staging", "are my tests any good?", "does the API match the spec?". Needs the conversational-api-test-mcp server connected; if its tools are missing, use the install-conversational-api-test-mcp skill.
---

# Conversational API testing

The `conversational-api-test-mcp` server sends HTTP requests that are **declared in YAML** (`.mcp/api/*.yaml`), resolves secrets from **`.env.mcp.local`**, and returns compact results in **TOON**. Your job is to pick the right tool and the right `requestId`, spend few tokens, and never handle credentials yourself.

## Ground rules

1. **The server sends requests, you don't.** Never hand-write `curl`/`fetch` for an endpoint that exists in a definition; call `execute_api_request` with its `requestId`. If it doesn't exist yet, create it first (see "Add a request").
2. **Secrets stay out of the chat.** Values shown as `[REDACTED]` are still stored in the session and used by later requests. Never ask the user to paste a token or password; tell them which key to fill in `.env.mcp.local` and let them do it.
3. **`workspaceRoot` once.** Pass the absolute path of the project on the first call; the server remembers it. Omit it afterwards.
4. **Read TOON as-is.** Results are `key: value` lines and tables like `checks[13]{id,result,detail}:` followed by CSV rows. Do not `JSON.parse` them.
5. **Ask before anything state-changing.** POST/PUT/PATCH/DELETE against a shared environment, `includeDestructive: true` (Vander, contract drift), writing files (`upsert_canonical_api_definition` with `dryRun: false`, `infer_crud_flows` with `apply: true`, `export_contract` with `overwrite: true`), `init_workspace`, and evals with many (possibly paid) requests all need the user's yes first — name the environment.

## Find your way around (cheapest first)

1. `list_api_definitions` → which YAML files exist.
2. `summarize_api_definition` with `detailLevel: "names_only"` → endpoint ids, variable keys, flow and eval names.
3. `read_api_definition` → only when you need the full file.
4. `explain_request_context` → which variable keys come from YAML, `.env.mcp.local` or the session (debugging unresolved `{{KEY}}`).

No `.mcp/api/` folder yet? Offer `init_workspace` (after asking). It creates the folder, a runnable demo against httpbin.org, an `.env.mcp.local` template and the `.gitignore` line, and never overwrites anything.

## Run things

| Goal | Tool | Notes |
|------|------|-------|
| One request | `execute_api_request` | `definitionRelativePath` + `requestId`. Default `responseDetail: "summary"`; use `"minimal"` when only status matters. |
| Only part of the body | same, with `jsonPathSelect` | Project first (`$.items[*].id`) before raising `maxBodyChars`. |
| Several requests in order | `execute_api_flow` | Inline `steps` or `flowName` from the YAML. One call instead of N. Per step: `retry`, `poll`, `assert`, `optional`, `jsonPathSelect`. |
| See what would be sent | `dry_run_request` | Builds URL/headers/body, sends nothing, credentials redacted. |
| Check the last response | `assert_response` | `status`, `jsonPathExists`, `maxDurationMs`, `checks`. |
| Change environment | `set_environment` | e.g. `STAGING`: `{{BASE_URL}}` then reads `STAGING_BASE_URL` first. |
| Set/read a session value | `set_environment_variable` / `get_environment_variable` | Captures land here too. |

Login is automatic when the endpoint has `auth_dependency`: the server runs the login first when its captured token is missing and again after a `401`. Don't call the login yourself unless asked.

## Add a request

- **User pasted a cURL** → `import_curl` (`curl` verbatim, a `requestId`, optional `definitionRelativePath`). Credentials go to `.env.mcp.local` automatically.
- **Postman / OpenAPI / Insomnia / HAR** → `discover_legacy_api_sources` to find files, then `convert_legacy_to_canonical` with `legacyRelativePath`, or `legacyContent` for pasted text. Postman test and pre-request scripts become `assert`, `capture` and generated variables where possible; read the `losses` it reports back to the user. An OpenAPI import also writes `assert.schema` and `body_schema` pointing into the spec. A HAR keeps the API calls of the main host and adds a `recorded` flow.
- **Postman environment export** → `import_postman_environment` (`legacyRelativePath` or `legacyContent`, optional `environment: "STAGING"` to prefix keys). Values go to `.env.mcp.local` and are never echoed; tell the user to fill the empty ones it lists.
- **CRUD endpoints already there** → `infer_crud_flows` proposes create → read → update → read → delete → read-again (must be 404/410). Show the proposal, then `apply: true` after the user agrees.
- **Described in words** → `upsert_canonical_api_definition` with `mergeMode: "append_endpoints"`. It is a dry run by default: show the user the `preview`, then repeat with `dryRun: false, confirm: true`.
- **Too many YAML files** → `reorganize_mcp_api_definitions` (`mode: "plan"` first).

The YAML shape (endpoints, `capture`, `auth_dependency`, `roles`, `body_schema`, `mock`, flows, value checks, `schema`, `snapshot`, evals) is in [references/yaml-cheatsheet.md](references/yaml-cheatsheet.md). Read it before writing or editing a definition by hand.

## Review an endpoint — VANDER / Vander

When the user says "Vander", "hi Vander", or asks for a VANDER review, call **`summon_vander`** (with `workspaceRoot`) first and answer as Vander from then on. Otherwise answer as yourself but you can still use the checks:

1. `plan_vander_checks` → the checklist for a `requestId`; sends nothing. Tell the user in 2–3 lines what runs automatically and what is state-changing.
2. `run_vander_checks` → executes the automatic checks. Keep `includeDestructive: false` unless the user agreed to state-changing probes in that environment.
3. Explore the 2–3 most relevant `manual` ideas with `execute_api_request` / `dry_run_request`.

Two declarations make the review stronger — suggest them when missing: `roles` at the top of the YAML (one `Authorization` per other identity) adds **BOLA** probes on endpoints that address one object (`allow_roles` exempts roles that may read it), and `body_schema` on an endpoint adds boundary, enum and format probes to the Negative axis. Both are in the cheatsheet.
4. Report: verdict line (pass / fail / skipped), one line per axis in V-A-N-D-E-R order (✅ / ❌ / ⚪, evidence for every ❌), findings most severe first, then what was **not** tested. Never present skipped or manual checks as passed.

## Endpoints whose answer varies (LLM, RAG, search)

One green request proves nothing. Use `run_eval` (`evalName` from the YAML, or inline `requestId` + `cases`): each case is repeated and passes on a pass rate. Put everything checkable by code in `expect` (status, latency, words that must/mustn't appear, refusal for out-of-scope questions, citations ⊆ retrieved ids). Use `judge` samples only for what code can't decide, and **report your grading as judgement, separate from the code-verified results**. `run_eval` refuses when cases × repeat > `maxRequests` (default 30) — ask before raising it.

## Test the tests

A green suite only says the asserts passed. `mutate_assertions` (`flowName` or `requestId`) runs it once — real requests — then breaks each response (field gone, type changed, `null`, empty list, status 500/404, 10x slower) and reports a score plus, per surviving mutation, an `addToAssert`. `useLastResponse: true` with a `requestId` sends nothing. Suggest only the additions on stable fields (not ids or timestamps), and edit the YAML only after the user agrees.

Stronger asserts to propose: `schema` (inline JSON Schema or `openapi.yaml#/components/schemas/X`) and `snapshot` (`shape` by default; `values` masks ids and dates). Snapshots live in `.mcp/snapshots/` and should be committed.

## Contracts, mocks and CI

| Goal | How |
|------|-----|
| Does the API still match its OpenAPI? | `check_contract_drift` with `openapiRelativePath`. Read-only requests unless `includeDestructive`. Rows: ok / drift / not-in-spec / skipped, plus spec operations no request covers. |
| Hand the contract to someone else | `export_contract` with `format`: `openapi` (3.1), `arazzo` (flows as workflows) or `pact` (v3 draft, optional `consumer`). Writes under `.mcp/contracts/`; present it as a draft to review. |
| Frontend or CI without the real API | Tell the user to run `npx conversational-api-test-mcp mock --port 4010` (from a clone: `node <repo>/dist/index.js mock`). Answers come from each endpoint's `mock` block, a `values` snapshot or a schema sample. It keeps no state. |
| Run flows in a pipeline | `npx conversational-api-test-mcp run --env STAGING --reporter junit --out reports/api.xml` (`--flow`, `--request`, `--bail`, `--update-snapshots`). Exit 0 pass, 1 failure, 2 usage error. Secrets come from a CI step that writes `.env.mcp.local`. |
| Find a failing call in the APM | `tracing: true` (or `{ url: "https://apm/trace/{traceId}" }`) at the top of the YAML sends a W3C `traceparent` and reports the trace id. |

These are terminal commands for the user, not MCP tools; don't start a long-running `mock` server yourself unless asked.

## When something goes wrong

| Symptom | Do |
|---------|----|
| Tools not available | The server isn't connected. Use the `install-conversational-api-test-mcp` skill, or ask the user to restart/reload their client. |
| Empty definition list | Wrong `workspaceRoot` (must be absolute), or no `.yaml` under `.mcp/api/`. |
| `{{KEY}}` sent literally | Missing key in `.env.mcp.local`, wrong environment prefix, or a shell var not listed in `MCP_API_ENV_PASSTHROUGH`. Use `explain_request_context`. |
| `401` | Check `set_environment`, the endpoint's `auth_dependency`, captures, and that the user filled `.env.mcp.local`. |
| Body truncated | Use `jsonPathSelect`; only then `maxBodyChars` or `responseDetail: "full"`. |
| `schema` / `snapshot` failure after an intended API change | Confirm with the user, then update the schema or rerun with `--update-snapshots` (`MCP_UPDATE_SNAPSHOTS=1`). |
| Host blocked | `MCP_API_ALLOWED_HOSTS` is set in the server config and doesn't list that host. |
