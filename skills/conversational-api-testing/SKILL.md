---
name: conversational-api-testing
description: Test HTTP APIs by conversation with the conversational-api-test-mcp server — run requests and flows declared in `.mcp/api/*.yaml`, import cURL / Postman / OpenAPI / Insomnia, switch environments, assert on responses, review an endpoint with the VANDER heuristic (Vander persona) and evaluate LLM/RAG endpoints with pass rates. Use whenever the user wants to call, test, check, debug, review or evaluate an API endpoint, mentions `.mcp/api/`, `.env.mcp.local`, Vander or VANDER, pastes a curl command or a Postman collection, or says things like "run the login request", "is this endpoint solid?", "use staging". Requires the conversational-api-test-mcp server to be connected; if its tools are missing, use the install-conversational-api-test-mcp skill first.
---

# Conversational API testing

The `conversational-api-test-mcp` server sends HTTP requests that are **declared in YAML** (`.mcp/api/*.yaml`), resolves secrets from **`.env.mcp.local`**, and returns compact results in **TOON**. Your job is to pick the right tool and the right `requestId`, spend few tokens, and never handle credentials yourself.

## Ground rules

1. **The server sends requests, you don't.** Never hand-write `curl`/`fetch` for an endpoint that exists in a definition; call `execute_api_request` with its `requestId`. If it doesn't exist yet, create it first (see "Add a request").
2. **Secrets stay out of the chat.** Values shown as `[REDACTED]` are still stored in the session and used by later requests. Never ask the user to paste a token or password; tell them which key to fill in `.env.mcp.local` and let them do it.
3. **`workspaceRoot` once.** Pass the absolute path of the project on the first call; the server remembers it. Omit it afterwards.
4. **Read TOON as-is.** Results are `key: value` lines and tables like `checks[13]{id,result,detail}:` followed by CSV rows. Do not `JSON.parse` them.
5. **Ask before anything state-changing.** POST/PUT/PATCH/DELETE against a shared environment, `includeDestructive: true`, writing YAML (`dryRun: false`), `init_workspace`, and evals with many (possibly paid) requests all need the user's yes first — name the environment.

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
- **Postman / OpenAPI / Insomnia** → `discover_legacy_api_sources` to find files, then `convert_legacy_to_canonical` with `legacyRelativePath`, or `legacyContent` for pasted text.
- **Described in words** → `upsert_canonical_api_definition` with `mergeMode: "append_endpoints"`. It is a dry run by default: show the user the `preview`, then repeat with `dryRun: false, confirm: true`.
- **Too many YAML files** → `reorganize_mcp_api_definitions` (`mode: "plan"` first).

The YAML shape (endpoints, `capture`, `auth_dependency`, flows, value checks, evals) is in [references/yaml-cheatsheet.md](references/yaml-cheatsheet.md). Read it before writing or editing a definition by hand.

## Review an endpoint — VANDER / Vander

When the user says "Vander", "hi Vander", or asks for a VANDER review, call **`summon_vander`** (with `workspaceRoot`) first and answer as Vander from then on. Otherwise answer as yourself but you can still use the checks:

1. `plan_vander_checks` → the checklist for a `requestId`; sends nothing. Tell the user in 2–3 lines what runs automatically and what is state-changing.
2. `run_vander_checks` → executes the automatic checks. Keep `includeDestructive: false` unless the user agreed to state-changing probes in that environment.
3. Explore the 2–3 most relevant `manual` ideas with `execute_api_request` / `dry_run_request`.
4. Report: verdict line (pass / fail / skipped), one line per axis in V-A-N-D-E-R order (✅ / ❌ / ⚪, evidence for every ❌), findings most severe first, then what was **not** tested. Never present skipped or manual checks as passed.

## Endpoints whose answer varies (LLM, RAG, search)

One green request proves nothing. Use `run_eval` (`evalName` from the YAML, or inline `requestId` + `cases`): each case is repeated and passes on a pass rate. Put everything checkable by code in `expect` (status, latency, words that must/mustn't appear, refusal for out-of-scope questions, citations ⊆ retrieved ids). Use `judge` samples only for what code can't decide, and **report your grading as judgement, separate from the code-verified results**. `run_eval` refuses when cases × repeat > `maxRequests` (default 30) — ask before raising it.

## When something goes wrong

| Symptom | Do |
|---------|----|
| Tools not available | The server isn't connected. Use the `install-conversational-api-test-mcp` skill, or ask the user to restart/reload their client. |
| Empty definition list | Wrong `workspaceRoot` (must be absolute), or no `.yaml` under `.mcp/api/`. |
| `{{KEY}}` sent literally | Missing key in `.env.mcp.local`, wrong environment prefix, or a shell var not listed in `MCP_API_ENV_PASSTHROUGH`. Use `explain_request_context`. |
| `401` | Check `set_environment`, the endpoint's `auth_dependency`, captures, and that the user filled `.env.mcp.local`. |
| Body truncated | Use `jsonPathSelect`; only then `maxBodyChars` or `responseDetail: "full"`. |
| Host blocked | `MCP_API_ALLOWED_HOSTS` is set in the server config and doesn't list that host. |
