# Client configuration reference

Every client runs the server the same way — **stdio**, command `node`, one argument: the absolute path to `dist/index.js` (written as `SERVER` below; forward slashes work on Windows too). Only the file and the wrapping key change.

When editing by hand: add the entry next to the existing ones, never remove other servers, and keep the file valid (JSON files must stay JSON; some accept comments, which `register.mjs` refuses to rewrite).

## Claude Code

CLI (preferred):

```bash
claude mcp add --scope user conversational-api-test-mcp -- node SERVER
# project-wide, committed in .mcp.json:
claude mcp add --scope project conversational-api-test-mcp -- node SERVER
```

`.mcp.json` at the project root:

```json
{
  "mcpServers": {
    "conversational-api-test-mcp": { "command": "node", "args": ["SERVER"] }
  }
}
```

## Claude Desktop

File: macOS `~/Library/Application Support/Claude/claude_desktop_config.json` · Windows `%APPDATA%\Claude\claude_desktop_config.json` · Linux `~/.config/Claude/claude_desktop_config.json`. Same `mcpServers` shape as above. Quit and reopen the app.

## Cursor

File: `~/.cursor/mcp.json` (all projects) or `<project>/.cursor/mcp.json`. Same `mcpServers` shape.

## VS Code + GitHub Copilot

File: `<project>/.vscode/mcp.json`, or the user-profile `mcp.json` (command "MCP: Open User Configuration"). Note the key is `servers` and `type` is required:

```json
{
  "servers": {
    "conversational-api-test-mcp": { "type": "stdio", "command": "node", "args": ["SERVER"] }
  }
}
```

CLI alternative: `code --add-mcp '{"name":"conversational-api-test-mcp","command":"node","args":["SERVER"]}'`.

## Windsurf

File: `~/.codeium/windsurf/mcp_config.json`. Same `mcpServers` shape.

## OpenAI Codex

CLI: `codex mcp add conversational-api-test-mcp -- node SERVER`

File: `~/.codex/config.toml` (or `$CODEX_HOME/config.toml`; recent versions also read `<project>/.codex/config.toml` in trusted projects):

```toml
[mcp_servers.conversational-api-test-mcp]
command = "node"
args = ["SERVER"]

# optional
[mcp_servers.conversational-api-test-mcp.env]
MCP_API_ALLOWED_HOSTS = "api.example.com"
```

## Gemini CLI

File: `~/.gemini/settings.json` or `<project>/.gemini/settings.json`. Same `mcpServers` shape, merged into the existing settings object. CLI alternative: `gemini mcp add conversational-api-test-mcp node SERVER`.

## opencode

File: `~/.config/opencode/opencode.json` or `<project>/opencode.json`:

```json
{
  "mcp": {
    "conversational-api-test-mcp": { "type": "local", "command": ["node", "SERVER"], "enabled": true }
  }
}
```

## Other clients

Cline, Roo Code, Zed, JetBrains AI Assistant, Amazon Q, LM Studio and most others accept the same stdio definition through their MCP settings UI or JSON:

- name: `conversational-api-test-mcp`
- transport: stdio
- command: `node`
- args: `["SERVER"]`

Zed uses `context_servers` in its `settings.json` instead of `mcpServers`.

## Windows notes

- `node` is an `.exe`, so it needs no `cmd /c` wrapper (that is only for `npx`, which this setup doesn't use).
- If a client can't find `node` (GUI apps sometimes start with a reduced PATH), use the full path from `where node` (Windows) or `which node` (macOS/Linux) as the command.

## Server environment variables

Add them only when the user asks (`--env KEY=VALUE` in `register.mjs`, or an `env` object in the entry):

| Variable | Effect |
|----------|--------|
| `MCP_WORKSPACE_ROOT` | Default project path when a tool call omits `workspaceRoot`. |
| `MCP_API_ALLOWED_HOSTS` | Comma-separated hostnames requests may target. Unset = any host. |
| `MCP_API_ENV_PASSTHROUGH` | Env var names exposed to `{{env.NAME}}` (trailing `*` = prefix). Unset = none. |
| `MCP_API_MAX_RESPONSE_BYTES` | Response size cap. Default 10 MB. |
| `MCP_API_REVEAL_SECRETS` | `true` disables redaction. Local debugging only — never set it by default. |
