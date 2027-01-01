# Setup, diagnostics and Atlas coexistence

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

## Keep Atlas or switch guidance

Output can run alongside Atlas code discovery. Continue using Atlas as usual where it already wraps command output, or invoke Output explicitly where you control the command. Select one output wrapper for each invocation.

To switch defaults, run `doctor`, then preview Claude Code setup or review the manual instructions for your engine. If a conflict is reported, use Atlas's own settings or tools to disable its output wrapping before applying Output guidance. For manual hosts, inspect existing rules and hooks before adding the instructions. Check managed settings, custom paths, and rules loaded by plugins in the host itself.

Copy only the wanted settings from Atlas into project `.faber-output.json` or user `.faber/output/config.json` under the selected home. Older saved files remain at their original Atlas paths. To switch back, undo the Claude Code block or remove the text you added manually, then restore your preferred Atlas guidance through Atlas.

## Diagnostics

`faber-output doctor` reads the Output config, storage safety and retention, the Claude Code guidance block, and detectable Atlas conflicts. It reports counts and next steps without changing settings or deleting files. A warning returns exit status 1. An informational result alone is compatible with exit status 0. This includes a project that has yet to offload a command. The checks use `FABER_USER_HOME` when set and the user home otherwise.

Doctor reports the configured text masking state and whether it comes from defaults, user config or project config. Masking off, an ignored project opt-out, or invalid configuration produces a warning. If configuration is invalid, the masking state is unresolved. A command run with `--no-redact` can override the configured state for that invocation. Binary stdout bypasses text masking.
