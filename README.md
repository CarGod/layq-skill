# LayQ Skill & Plugin

Design-first UI planning, design tokens, React components, and three-stage UI review audits for coding agents.

This public shell ships only the lightweight agent skill router (`skills/layq/SKILL.md`), native plugin manifests, and the remote MCP declaration pointing to `https://layq.dev/mcp`. All specs, rules, starters, and member components stay on the LayQ server and are checked against your signed-in LayQ account.

## Install

### Universal (`npx skills add`)

Works with Cursor, Claude Code, Codex, Qoder, GitHub Copilot, Gemini CLI, Cline, Windsurf, Amp, Zed, and Roo:

```bash
npx skills add CarGod/layq-skill
```

### Claude Code

```text
/plugin marketplace add CarGod/layq-skill
/plugin install layq@layq
```

Connect the remote MCP server if not enabled from `.mcp.json`:

```bash
claude mcp add --transport http layq --scope user https://layq.dev/mcp
```

### Codex

```bash
codex plugin marketplace add CarGod/layq-skill
codex plugin add layq@layq
codex mcp add layq --url https://layq.dev/mcp
```

### Cursor

Install the skill with `npx skills add CarGod/layq-skill`, and add the remote MCP server to `~/.cursor/mcp.json` (or project `.mcp.json`):

```json
{
  "mcpServers": {
    "layq": {
      "url": "https://layq.dev/mcp"
    }
  }
}
```

### GitHub Copilot

```bash
copilot plugin marketplace add CarGod/layq-skill
copilot plugin install layq@layq
```

### Factory Droid

```bash
droid plugin marketplace add https://github.com/CarGod/layq-skill
droid plugin install layq@layq
```

### Qoder

```bash
git clone https://github.com/CarGod/layq-skill.git
qoder plugins validate ./layq-skill
qoder plugins install ./layq-skill
```

### Pi

```bash
pi install https://github.com/CarGod/layq-skill
```

## Sign in & verify

Once installed, restart your agent if it loads MCP servers at startup and call the LayQ `account` tool. Your browser opens to sign in with your LayQ account (Free, Pro, or Ultra). For headless environments, create an agent key at `https://layq.dev/en/agents/` and set `LAYQ_KEY` or `Authorization: Bearer <key>`.

## Security & verification

```bash
node scripts/verify-public-shell.mjs
```

This checks the exact 12-file whitelist, manifest version synchronization, `MAX_SKILL_BYTES`, remote-only `.mcp.json`, and zero leakage of server-only material.
