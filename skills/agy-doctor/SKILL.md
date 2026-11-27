---
name: agy-doctor
description: Diagnose Antigravity problems on this machine — "Agent terminated due to error", the agent freezing inside a git repo, network or proxy failures (git clone, googleapis), Chinese localization lost after a client update, PowerShell profile errors polluting every command, and plugin or MCP config parse errors. Use when the user reports Antigravity misbehaving or asks for a health check.
---

# agy-doctor

## Run

The script is `scripts/doctor.mjs` in the plugin root (two directories above
this file). It needs network access and reads the Antigravity install
directory, so run it with `BypassSandbox: true`:

```
node "<plugin>/scripts/doctor.mjs" --dir "<workspace>"
```

Add `--json` for machine-readable output. It finishes in about 10 seconds.

## What it checks

| Check | Problem it catches |
| :--- | :--- |
| Node.js | Version below 20 (plugins such as agy-fast need it) |
| Antigravity install | Version, and installs off the system drive (auto-update failures) |
| Chinese localization | `app.asar.bak` exists but the client is English again: an update overwrote the patch |
| Git / worktree | `extensions.worktreeConfig=true`, which the built-in git library cannot parse |
| Direct network | googleapis (API, OAuth), GitHub, npm reachability and latency |
| Proxy | System proxy, env vars, git `http.proxy`, local proxy ports and whether they reach GitHub |
| PowerShell profile | Errors printed on every shell start, which pollute every command output |
| Plugin configs | Unparseable `plugin.json` / `mcp_config.json` / `hooks.json`, duplicate plugin names |

The plugin also runs `--quick` at session start and shows a notice only when
the localization was overwritten.

## Rules

- Report every `warn` / `fail` line with its fix, in the user's language.
  Skip the `ok` lines unless asked.
- Direct-connection failures are expected when the client uses a system
  proxy; say so instead of alarming the user.
- Apply a fix only after the user agrees. Back up any file before editing it.
- Never end the Antigravity process, never hand-edit
  `~/.gemini/config/config.json`, and never replace `app.asar` while the
  client is running.
- For localization overwrites, point to the localization project's own
  restore script; do not copy `app.asar` files by hand unless the user asks.
