# Setup and diagnostics

Use explicit runs immediately after installation.

```sh
faber-output run -- npm test
faber-output doctor
```

## Claude Code

Preview the optional personal guidance before applying it.

```sh
faber-output init --engine claude-code --preview
faber-output init --engine claude-code
```

The block lives in `.claude/CLAUDE.md` inside the selected home. It tells the agent when to invoke Output explicitly and how to inspect a saved log. Setup updates intact older Output guidance and preserves the surrounding text and POSIX permission bits of the existing file. Tool permissions are configured by the host. See [Claude Code instructions](https://code.claude.com/docs/en/memory) and [Claude Code settings](https://code.claude.com/docs/en/settings).

To preview removing the block, add `--undo` to the preview command. To remove it, run `faber-output init --engine claude-code --undo`. If you edited the block, review it manually before removing it. Undo leaves project logs, Output configuration, backups and unrelated instructions available.

## Codex, Cursor and Antigravity

Run `faber-output init --engine <engine>` to print copyable instructions. Add or remove them manually in the host.

| Engine | Where to review guidance |
| :--- | :--- |
| Codex | The applicable `AGENTS.md`. [Codex instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md) |
| Cursor | A User Rule or a rule in `.cursor/rules/`. [Cursor rules overview](https://cursor.com/blog/agent-best-practices) |
| Antigravity | Project `AGENTS.md` or user `~/.gemini/GEMINI.md`. [Antigravity rules](https://antigravity.google/docs/rules/) |

## Diagnostics

`faber-output doctor` reads the Output config, storage safety and retention, and the Claude Code guidance block. It reports counts and next steps without changing settings or deleting files. A warning returns exit status 1. An informational result alone is compatible with exit status 0. This includes a project that has yet to offload a command. The checks use `FABER_USER_HOME` when set and the user home otherwise.

Doctor reports the configured text masking state and whether it comes from defaults, user config or project config. Masking off, an ignored project opt-out, or invalid configuration produces a warning. If configuration is invalid, the masking state is unresolved. A command run with `--no-redact` can override the configured state for that invocation. Binary stdout bypasses text masking.
