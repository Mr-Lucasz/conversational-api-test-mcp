---
name: install-conversational-api-test-mcp
description: Install and configure the conversational-api-test-mcp server (API testing over MCP, with the Vander QA persona) in the user's MCP client — Claude Code, Claude Desktop, Cursor, VS Code / GitHub Copilot, Windsurf, OpenAI Codex, Gemini CLI or opencode — from a single request. Clones and builds the server, registers it in the right config file without touching other servers, optionally installs the companion usage skill, and prepares the project's `.mcp/api/` workspace. Use when the user asks to install, set up, add, configure, connect or update conversational-api-test-mcp (or "the API testing MCP", "Vander"), or when its tools are missing.
---

# Install conversational-api-test-mcp

Goal: in one pass, leave the user with the server built, registered in **their** client, and a project ready to test. Work through the steps in order, and report what you did at the end. Commands below are POSIX shell; on Windows PowerShell they work as written except where noted.

Repository: `https://github.com/Mr-Lucasz/conversational-api-test-mcp`

## 1. Check prerequisites

- `node --version` must be **≥ 20**. If it is missing or older, stop and tell the user to install Node.js LTS from https://nodejs.org (don't install it for them).
- `git --version` must work.

## 2. Get and build the server

Choose the install directory, in this order:

1. If the current working directory **is** a clone of this repository (its `package.json` has `"name": "conversational-api-test-mcp"`), use it.
2. Otherwise use `~/.conversational-api-test-mcp` (Windows: `$HOME\.conversational-api-test-mcp`), unless the user named another place.

```bash
# fresh install
git clone --depth 1 https://github.com/Mr-Lucasz/conversational-api-test-mcp.git ~/.conversational-api-test-mcp
# already there → update instead
git -C ~/.conversational-api-test-mcp pull --ff-only

cd ~/.conversational-api-test-mcp
npm ci
npm run build
```

Confirm `dist/index.js` exists. Call this absolute path **SERVER** below. If the build fails, show the error to the user and stop.

## 3. Work out which client to configure

You usually know which client you are running in — configure that one. Use this mapping:

| You are running in… | `--client` | Default scope |
|---------------------|-----------|---------------|
| Claude Code (CLI, desktop Code tab, IDE extension) | `claude-code` | user (via `claude mcp add`) |
| Claude Desktop (chat app) | `claude-desktop` | user |
| Cursor | `cursor` | user (`~/.cursor/mcp.json`) |
| VS Code with GitHub Copilot | `vscode` | project (`.vscode/mcp.json`) |
| Windsurf | `windsurf` | user |
| OpenAI Codex (CLI, IDE extension or app) | `codex` | user (`~/.codex/config.toml`) |
| Gemini CLI | `gemini` | user |
| opencode | `opencode` | user |

If you can't tell, run `node <install dir>/skills/install-conversational-api-test-mcp/scripts/register.mjs --detect` and ask the user which client(s) to configure. If the user asked for several clients, register each one.

Scope: **user** makes the server available in every project; **project** writes a config file inside the current project that can be committed so teammates get it too (but it contains an absolute path from this machine — mention that). Use the default unless the user says otherwise.

## 4. Register the server

Use the bundled script — it merges into existing config, keeps every other server, writes a one-time `.bak` backup and refuses to rewrite a file it cannot parse:

```bash
node <install dir>/skills/install-conversational-api-test-mcp/scripts/register.mjs \
  --client <client> [--scope user|project] [--project <absolute project path>]
```

- Run it once with `--dry-run` first if the user wants to see the change.
- `--env KEY=VALUE` (repeatable) adds environment variables to the server, e.g. `--env MCP_API_ALLOWED_HOSTS=api.example.com`. Only add these if the user asked; see the table in [references/clients.md](references/clients.md#server-environment-variables).
- For project scope, pass `--project` with the absolute path of the project the user wants to test.
- The command is plain `node`, except for Claude Desktop, which gets the absolute path of the Node running the script (GUI apps often miss nvm/volta on PATH). Override with `--node <path>` if the client reports "spawn node ENOENT".
- If the script reports a file it cannot parse (JSONC with comments, e.g. some Gemini or VS Code settings), add the entry by hand using the exact snippet for that client in [references/clients.md](references/clients.md), keeping the rest of the file intact.
- Client not in the list (Cline, Roo, Zed, JetBrains AI, Amazon Q, others)? Use the generic stdio entry in [references/clients.md](references/clients.md#other-clients).

Claude Code, user scope, is done through the `claude` CLI. If the script prints the command instead of running it (CLI not on PATH), run that command yourself or give it to the user.

## 5. Install the usage skill (recommended)

The companion skill `conversational-api-testing` teaches any agent how to drive the server well (cheap discovery, flows, Vander reviews, evals). Install it with the cross-agent skills CLI:

```bash
npx skills add Mr-Lucasz/conversational-api-test-mcp --skill conversational-api-testing
```

If that CLI is unavailable or the user declines `npx`, copy `<install dir>/skills/conversational-api-testing/` into the client's skills folder by hand (for example `~/.claude/skills/` for Claude Code, `~/.codex/skills/` or `~/.agents/skills/` for Codex, `.cursor/skills/` for Cursor, `.github/skills/` for Copilot). Skip silently for clients without skill support (Claude Desktop, Windsurf).

## 6. Prepare the project (ask first)

If the user has a project they want to test and it has no `.mcp/api/` folder yet, offer to create the workspace. Once the server is connected, this is the `init_workspace` tool (creates `.mcp/api/` with a runnable httpbin.org demo, an `.env.mcp.local` template, and the `.gitignore` line; never overwrites files). If the server is not connected yet in this session, tell the user to do it after the restart by saying **"hi Vander"**.

Never put API tokens or passwords in config files or in the chat: they belong in the project's `.env.mcp.local`, which the user fills in.

## 7. Restart and verify

Most clients only start MCP servers at launch. Tell the user exactly what to do:

| Client | How to load the new server |
|--------|----------------------------|
| Claude Code | Start a new session (or `/mcp` to check it is listed as connected). |
| Claude Desktop | Quit fully (tray/menu bar) and reopen. |
| Cursor | Settings → MCP → refresh/toggle the server, or reload the window. |
| VS Code | Open `.vscode/mcp.json` (or the user `mcp.json`) and click **Start** above the server, or run "MCP: List Servers". |
| Windsurf | Cascade → MCP servers → Refresh. |
| Codex | Start a new `codex` session; `codex mcp list` shows it. |
| Gemini CLI | Restart `gemini`; `/mcp` lists it. |
| opencode | Restart `opencode`. |

Quick self-test you can run now, without a client (same command in bash and PowerShell). The reply must contain `"serverInfo":{"name":"conversational-api-test-mcp"`:

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"check","version":"1"}}}' | node <SERVER>
```

## 8. Report

Finish with a short summary: where the server lives (SERVER path), which client config file(s) changed (and the `.bak` backups), whether the usage skill was installed, what the user must do now (restart, fill `.env.mcp.local`), and the first thing to try:

> "hi Vander" — or — "run the demo request" after `init_workspace`.

## Updating and removing

- **Update:** `git -C <install dir> pull --ff-only && npm --prefix <install dir> ci && npm --prefix <install dir> run build`, then restart the client. The registered path doesn't change.
- **Remove:** delete the `conversational-api-test-mcp` entry from the client config (or `claude mcp remove --scope user conversational-api-test-mcp` / `codex mcp remove conversational-api-test-mcp`), then delete the install directory. Ask before deleting anything.
