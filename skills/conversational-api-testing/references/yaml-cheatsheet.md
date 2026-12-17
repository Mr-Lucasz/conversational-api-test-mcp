# `.mcp/api/*.yaml` cheatsheet

One file per service, under `.mcp/api/` at the project root. Prefer the import tools (`import_curl`, `convert_legacy_to_canonical`) and `upsert_canonical_api_definition` over hand edits; they validate and keep credentials out of the file.

## Whole file

```yaml
version: "1"
service: shop                      # optional, used to group files
base_url: "{{BASE_URL}}"           # may include a path prefix: https://host/api/v1
variables:                         # lowest-priority defaults
  PAGE_SIZE: "20"
endpoints: [...]
flows: {...}                       # optional
evals: {...}                       # optional
```

## Endpoint

```yaml
- id: create_order                 # what you pass as requestId
  method: POST                     # GET POST PUT PATCH DELETE HEAD OPTIONS
  path: /orders                    # appended to base_url; an absolute URL overrides it
  description: Create an order
  params: { dryRun: "false" }      # query string (string values)
  headers: { X-Tenant: "{{TENANT}}" }
  body:                            # JSON body — OR `form:` (url-encoded), never both
    sku: ABC-1
    qty: 2
  auth: Bearer {{TOKEN}}           # sets Authorization — OR `digest_auth: { username, password }`
  auth_dependency: login           # run `login` first if its captures are missing, again after a 401
  auth_retry_on_401: true          # default true
  capture:                         # session variable ← JSONPath on the response
    ORDER_ID: $.id
  assert:
    status: 201
    jsonPathExists: $.id
    maxDurationMs: 1500
    checks:
      - { path: $.status, equals: pending }
  sse: { textPath: $.delta.text }  # only for text/event-stream with an unusual delta path
```

Login endpoint pattern:

```yaml
- id: login
  method: POST
  path: /oauth/token
  form:
    grant_type: client_credentials
    client_id: "{{CLIENT_ID}}"
    client_secret: "{{CLIENT_SECRET}}"
  capture:
    TOKEN: $.access_token
```

## Variables

Priority (low → high): YAML `variables` → `.env.mcp.local` → session (captures, `set_environment_variable`).

- After `set_environment` with `STAGING`, `{{BASE_URL}}` reads `STAGING_BASE_URL` first, then `BASE_URL`.
- Macros: `{{$uuid}}`, `{{$timestamp}}`, `{{$date}}`, `{{$date:YYYY-MM-DD HH:mm:ss}}`.
- `{{env.NAME}}` reads the server's process env, only for names listed in `MCP_API_ENV_PASSTHROUGH`.
- An unresolved placeholder is sent literally as `{{KEY}}` so the problem is visible.

`.env.mcp.local` (project root, git-ignored, filled in by the user, never pasted in chat):

```dotenv
BASE_URL=https://api.example.com/v1
CLIENT_ID=...
CLIENT_SECRET=...
STAGING_BASE_URL=https://staging.example.com/v1
```

## Flows

```yaml
flows:
  create_and_wait:
    description: Create a job and wait for it
    steps:
      - create_job                       # a bare id
      - requestId: get_job
        poll: { untilJsonPath: "$.finishedAt", maxAttempts: 10, delayMs: 2000 }
        retry: { max: 3, delayMs: 500 }
        acceptStatus: [200]
        assert: { status: 200, jsonPathExists: "$.result" }
        jsonPathSelect: $.result         # return this step's body
        optional: false
```

Run with `execute_api_flow` + `flowName`.

## Value checks (`assert.checks`, flow `assert`, `assert_response`, eval `expect`)

Each check reads the value at `path` (JSONPath), or the whole body as text when `path` is omitted. Every operator in a check must hold; all failures are reported.

| Operator | Holds when |
|----------|-----------|
| `contains` / `containsAny` / `notContains` | text has all / one / none of the strings |
| `matches` | text matches the regex |
| `ignoreCase` | makes the four above case-insensitive |
| `equals` | value is exactly this (any JSON value) |
| `min` / `max` | number within bounds |
| `minLength` / `maxLength` | string or list length |
| `includesAll` / `includesAny` | list holds all / one of the values; `minRatio` relaxes `includesAll` (recall) |
| `subsetOf` | every value at `path` also appears at this other JSONPath (citations ⊆ sources) |

Unknown operators are a validation error, never a silent pass.

## Evals (LLM / RAG / search)

```yaml
evals:
  smoke:
    requestId: ask
    repeat: 3            # each case sent 3 times (max 20)
    passRate: 0.66       # case passes when ≥ 66% of its runs satisfy expect
    expect:              # applied to every case
      status: 200
      maxDurationMs: 8000
      checks:
        - { path: $.citations, subsetOf: "$.sources[*].id" }
    judge:               # optional: samples for the agent to grade
      answerPath: $.answer
      contextPath: $.sources[*].text
      questionVariable: question
      criteria: [faithfulness, relevance]
    cases:
      - name: refund_window
        variables: { question: How many days do I have to ask for a refund? }
        reference: 30 days from delivery.
        expect:
          checks:
            - { path: $.answer, contains: "30" }
```

Run with `run_eval` + `evalName`. Every run is a real request; the tool refuses when cases × repeat > `maxRequests` (default 30).
