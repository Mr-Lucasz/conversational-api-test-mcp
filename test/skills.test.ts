import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SKILLS = resolve(__dirname, "..", "skills");
const REGISTER = join(SKILLS, "install-conversational-api-test-mcp", "scripts", "register.mjs");

describe("skills/ frontmatter", () => {
  for (const dir of readdirSync(SKILLS)) {
    it(`${dir} has a valid SKILL.md header`, () => {
      const text = readFileSync(join(SKILLS, dir, "SKILL.md"), "utf8");
      const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
      const name = /^name: (.+)$/m.exec(header)?.[1].trim();
      const description = /^description: (.+)$/m.exec(header)?.[1].trim() ?? "";
      expect(name).toBe(dir);
      expect(name).toMatch(/^[a-z0-9-]{1,64}$/);
      expect(description.length).toBeGreaterThan(50);
      expect(description.length).toBeLessThanOrEqual(1024);
    });
  }
});

describe("register.mjs", () => {
  function sandbox() {
    const root = mkdtempSync(join(tmpdir(), "register-"));
    const server = join(root, "dist", "index.js");
    mkdirSync(join(root, "dist"));
    writeFileSync(server, "");
    const env = {
      ...process.env,
      HOME: join(root, "home"),
      USERPROFILE: join(root, "home"),
      APPDATA: join(root, "appdata"),
      XDG_CONFIG_HOME: join(root, "appdata"),
      CODEX_HOME: join(root, "home", ".codex"),
    };
    const run = (...args: string[]) =>
      execFileSync(process.execPath, [REGISTER, "--server", server, ...args], {
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      });
    return { root, server: server.replace(/\\/g, "/"), run };
  }

  it("merges into an existing JSON config and keeps other servers", () => {
    const { root, server, run } = sandbox();
    const file = join(root, "home", ".cursor", "mcp.json");
    mkdirSync(join(root, "home", ".cursor"), { recursive: true });
    writeFileSync(file, "﻿" + JSON.stringify({ mcpServers: { other: { command: "x" } }, keep: 1 }));

    run("--client", "cursor");
    const cfg = JSON.parse(readFileSync(file, "utf8"));
    expect(cfg.keep).toBe(1);
    expect(cfg.mcpServers.other).toEqual({ command: "x" });
    expect(cfg.mcpServers["conversational-api-test-mcp"]).toEqual({ command: "node", args: [server] });
    expect(existsSync(`${file}.bak`)).toBe(true);

    expect(run("--client", "cursor")).toContain("already configured");
  });

  it("writes the VS Code shape with `servers` and `type`", () => {
    const { root, server, run } = sandbox();
    const project = join(root, "proj");
    run("--client", "vscode", "--project", project, "--env", "MCP_API_ALLOWED_HOSTS=api.example.com");
    const cfg = JSON.parse(readFileSync(join(project, ".vscode", "mcp.json"), "utf8"));
    expect(cfg.servers["conversational-api-test-mcp"]).toEqual({
      type: "stdio",
      command: "node",
      args: [server],
      env: { MCP_API_ALLOWED_HOSTS: "api.example.com" },
    });
  });

  it("replaces its own Codex TOML section and leaves the rest alone", () => {
    const { root, server, run } = sandbox();
    const file = join(root, "home", ".codex", "config.toml");
    mkdirSync(join(root, "home", ".codex"), { recursive: true });
    writeFileSync(
      file,
      [
        'model = "m"',
        "[mcp_servers.conversational-api-test-mcp]",
        'command = "old"',
        "[mcp_servers.conversational-api-test-mcp.env]",
        'A = "1"',
        "[profiles.x]",
        'model = "z"',
        "",
      ].join("\n"),
    );
    run("--client", "codex");
    const toml = readFileSync(file, "utf8");
    expect(toml).toContain('model = "m"');
    expect(toml).toContain("[profiles.x]");
    expect(toml).not.toContain('command = "old"');
    expect(toml).not.toContain('A = "1"');
    expect(toml).toContain(`args = [${JSON.stringify(server)}]`);
    expect(toml.match(/\[mcp_servers\.conversational-api-test-mcp\]/g)).toHaveLength(1);
  });

  it("refuses to rewrite a file it cannot parse", () => {
    const { root, run } = sandbox();
    const file = join(root, "home", ".gemini", "settings.json");
    mkdirSync(join(root, "home", ".gemini"), { recursive: true });
    writeFileSync(file, "{ // comment\n}");
    expect(() => run("--client", "gemini")).toThrow();
    expect(readFileSync(file, "utf8")).toBe("{ // comment\n}");
  });
});
