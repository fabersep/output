# FaberSEP Output guide

## Commands

| Command | Use |
| --- | --- |
| `faber-output run [options] -- <command> [args...]` | Capture a direct, non-interactive command. |
| `faber-output init --engine <engine> [--preview] [--undo]` | Preview, apply, or undo Claude Code guidance, or print manual guidance for another engine. |
| `faber-output doctor` | Report configured text masking, its source, storage, retention and detectable Atlas conflicts without writing. Warnings yield exit status 1. |
| `faber-output --help` and `faber-output --version` | Print CLI options or the installed package version. |

Choose `--mode auto` for default command detection, `--mode check` for checks, or `--mode general` for a result preview. Place wrapper options before `--` and command arguments after it. Missing commands and invalid run configuration exit 2. An executable that cannot be started exits 127.

Use `grep -n 'pattern' <saved-path>` to find a line, or `sed -n '135,150p' <saved-path>` to inspect its surroundings. Substitute the exact path printed in the result and quote it if it contains spaces. The [package examples](benchmark.md) include a non-test command and a failed command with an error in the middle.

For offloaded JSON or NDJSON with child stderr, Output saves one combined `.log` and puts stderr diagnostics first, even when the command succeeds. The streams can interleave, and the original structured stdout may be unrecoverable. For a machine-readable export, run the producer directly and redirect stdout and stderr separately. File references point to complete lines. A diagnostic marked `[not saved]` may have been clipped by the capture limit, interleaved into a different line, or shown only in memory.

## Privacy and storage

Output uses the Git worktree root, or your current directory outside Git. Log files live at `.faber-output/logs/` and are excluded from Git through Output’s own ignore file. Output checks storage paths and uses restrictive permissions. It refuses home and filesystem roots as storage roots.

Defaults let ordinary cleaned text through up to 40 lines and 4,096 bytes. In auto mode, direct text reads such as `cat`, `head` or `sed` can pass through up to 30,000 bytes regardless of line count. Offloads save up to 10 MiB of incoming data per invocation by default. A warning marks truncation and preview-only lines. Retention prunes the oldest recognized finished logs toward 20 files and 20 MiB after concurrent runs settle, subject to protection for current results. Unrelated files and partials with live or ambiguous ownership are preserved.

Text masking covers recognized patterns such as supported token formats, URL credentials, private-key blocks and sensitive assignments. Review captures before sharing them. Arbitrary secrets can survive pattern masking. Binary stdout is stored without text masking, while its text stderr follows the effective masking policy. Ambiguous token counters such as `tokens: 12345` and `TokenCount: 880` can be masked alongside sensitive assignments. Run a trusted producer directly when you need the original counters. The wrapper itself sends no data to a service. A command it launches can use its own network access and credentials.

## Configuration

For settings other than text masking, CLI options take precedence over `.faber-output.json` in the project root, then `.faber/output/config.json` under the selected home, then defaults. `FABER_USER_HOME` overrides the selected home. Config layers must be regular JSON files no larger than 64 KiB. Limits with an `_mb` suffix use MiB. The capture cap must fit within the total retention limit.

Text masking defaults to on. An explicit user `redact_secrets: false` disables it unless the project sets `redact_secrets: true`. A project `redact_secrets: false` is ignored with a warning. Remove this setting from a project config copied from an older release. Use `--no-redact` for a deliberate per-run override. Before a run with masking off, Output warns on stderr and identifies the user setting or flag.

```json
{
  "max_lines": 60,
  "max_bytes": 8192,
  "max_capture_mb": 4,
  "max_total_mb": 16,
  "max_logs": 12,
  "check_commands": ["npm run verify", "!npm run build"]
}
```

A `check_commands` entry can add a recognized command or remove one with a leading `!`. See the [feature contract](features/01-command-output/prd.md#fr-04-configuration-limits-and-retention) for matching and storage boundaries.

## Setup, updates and removal

On Linux or macOS with Node.js 22 or 24, install Output or update it to the latest release with the same command.

```sh
npm install --global @fabersep/output
faber-output --version
```

If you installed with a custom npm prefix, pass that same `--prefix` when updating or removing the package. See [setup and diagnostics](setup.md) for optional Claude Code guidance, manual engines and Atlas coexistence. To update existing Claude Code guidance, preview and reapply the managed block.

To remove Output, first undo Claude Code guidance or remove the manual instructions you copied. Then run `npm uninstall --global @fabersep/output`. The npm uninstall removes the package and its executable. Project captures, user and project Output configuration, and any backups remain available. Inspect and remove those files separately if desired.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| No saved path | Short output passes through without a log. For an offload warning, run `doctor` in the same directory and check the storage root, write access and ignore file. |
| A relevant line says `[not saved]` | The command went past the input cap. Increase `max_capture_mb` within `max_total_mb` before a future run if appropriate. |
| Setup reports Atlas or invalid host settings | Review the file named in the diagnostic. Use Atlas’s own settings or tools to disable its wrapper, or keep using the direct Output command where you control wrapping. |
| Undo reports an edited block | Review the Output guidance markers and remove only your intended lines manually. |
| Guidance is not visible in the agent | Confirm that the host is reading the directory where you installed or copied the instructions. Check its project, user, plugin and managed settings. |
