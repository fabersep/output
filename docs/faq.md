# FaberSEP Output FAQ

These examples use [`@fabersep/output@0.1.1`](https://www.npmjs.com/package/@fabersep/output/v/0.1.1). See the [command guide](guide.md) for configuration and the [setup guide](setup.md) for optional agent instructions.

## Why use Output when I have tee, grep, and tail?

Use `grep` to find a known pattern, `tail` to read the end of a stream, and `tee` to make a copy as a command runs. Use Output when you want the command's exit status, a bounded first result, and a path to read details from the same invocation. Output handles local storage, masking, and retention. Choose your own capture strategy when you need a byte-for-byte archive or separate streams.

## How do I find an error in the middle?

Run this from a disposable project directory with Output installed. The command intentionally exits 23.

```sh
faber-output run -- node -e '
  for (let n = 1; n <= 280; n++) {
    console.log(n === 140 ? "Error: demo request timed out" : "processing record " + n);
  }
  process.exitCode = 23;
'
```

The preview shows `L140: Error: demo request timed out`. Copy the full path from the preview into the quoted value below. Both reads use the saved run.

```sh
saved='paste the exact saved path here'
grep -n 'Error:' "$saved"
sed -n '135,150p' "$saved"
```

The selector recognizes common diagnostic forms. Unfamiliar errors, repeated noise, and lines past the capture cap may require another approach. See the [standalone package examples](benchmark.md) for exact fixtures and byte counts.

## My agent already shortens tool results. When does Output help?

It helps most when a long command fails. In [our test](benchmark.md#claude-code-and-an-error-in-the-middle), Claude Code received only the start and the end of a failed command, with no path to the rest, so it ran the command again. With Output the agent sees likely errors from the middle and gets a file it can search.

If your agent already gives you a file with the full result, use that file. Output works before any shortening the agent applies, and the agent has to call Output for it to help.

## How does it differ from RTK?

[RTK](https://github.com/rtk-ai/rtk) has a separate filter for each of 100+ known commands, and in many agents a hook applies them automatically. A command without a filter passes through unchanged by default. When a command fails or a filter trims a list, RTK keeps the full output and the agent can read it with `rtk recall <hash>`.

Output applies the same rules to every command you wrap, including your own scripts. Every long result, passing or failing, is saved as an ordinary file, up to the size limit. The agent reads it with `grep`, `sed` or its own file tool. Recognized secrets are masked first.

RTK suits many short, common commands. A filtered `git diff`, for example, can tell an agent more than a generic preview. Output suits long tests, builds, linters and custom scripts where the agent needs to return to the same run. Use only one of them for each command. We do not claim that either one always puts less text in front of the agent.

This answer follows RTK's public documentation, read on 2 January 2027.

## How many tokens or dollars will I save?

There is no fixed percentage. Tiny results can get longer when they cross the offload threshold. An agent may read more from the file, and the host may already shorten results. Cost depends on the model, caching, history, and follow-up work. The [package examples](benchmark.md) measure shell output and retained bytes.

## What does PASS mean?

A recognized check or a run with `--mode check` exited zero and produced an uncapped, saved text capture eligible for the one-line result. The command's status tells you what the process reported. Inspect the log to see skipped tests or warnings. Short results pass through, and an offloaded structured result with child stderr gets a diagnostic card even on success. Use `--mode general` for the normal preview of an offloaded check.

## Does any content leave my machine?

The wrapper makes no network or model calls. The child runs with your environment and permissions and can make its own network requests. A host may send displayed output or text it reads from a saved log to its provider. Local files may also enter backups or be shared manually.

Text masking starts on. A project can enable it and an attempted project opt-out is ignored with a warning. An explicit user opt-out applies unless the project enables masking. `--no-redact` overrides the setting for one run and prints a warning. `faber-output doctor` reports the configured state and its source. Recognized binary stdout is stored verbatim, while its text stderr uses the effective policy. Pattern masking can miss secrets and hide useful token counters. Inspect excerpts before sharing. See [privacy and storage](guide.md#privacy-and-storage).

## Can I use a capture as a JSON or NDJSON export?

Use the producer directly and redirect stdout and stderr separately when you need machine-readable data. Short output can be cleaned and combined. When structured stdout is offloaded with child stderr, Output saves one combined `.log` and puts stderr diagnostics first. The streams can interleave and the original structured stdout may be unrecoverable. A clean structured capture may use a `.json` extension, subject to content recognition, cleanup, and the capture cap.

## What if the log is missing or a line says [not saved]?

Short results have no log. An offloaded result without a path can mean storage was unavailable. Check the warning and run `faber-output doctor` in the same project. A `[not saved]` line may be beyond the cap, interleaved within another line, or available only in the preview. Use the exact path and file line number when one is shown.

The default incoming capture cap is 10 MiB per invocation and retention targets 20 files and 20 MiB across finished captures. Two full-size captures can fill the byte budget. Older paths may disappear when later runs finish. Review and keep a separate copy when evidence must persist.

Read the exit status independently of storage. An invalid invocation or configuration exits 2. A child that cannot start exits 127. Supported interruptions return 128 plus the signal number.

## Which agents and CI runners can use it?

The CLI runs on Linux and macOS with Node.js 22 or 24. The [CI matrix](https://github.com/fabersep/output/actions/workflows/ci.yml) installs and exercises the packed executable. CI runners need an explicit artifact policy to keep captures after the job. Review logs before uploading them.

Use the wrapper for direct, non-interactive commands. Run prompts, terminal UIs, and commands that require stdin directly. Optional Claude Code guidance supports preview, apply, and undo. Codex, Cursor, and Antigravity get copyable manual instructions. Verify that your host actually invokes the wrapper when you want it to. See [setup](setup.md).

## How do I remove it?

Undo managed Claude Code guidance or remove the manual instructions you added. Then uninstall from the same npm prefix used for installation.

```sh
faber-output init --engine claude-code --undo
npm uninstall --global @fabersep/output
```

If you installed with a custom `--prefix`, use it for uninstall as well. Captures, settings, and backups remain available for review and separate removal.
