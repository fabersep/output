# FaberSEP Output

[![npm version](https://img.shields.io/npm/v/@fabersep/output)](https://www.npmjs.com/package/@fabersep/output)
[![CI](https://github.com/fabersep/output/actions/workflows/ci.yml/badge.svg)](https://github.com/fabersep/output/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/fabersep/output/blob/main/LICENSE)

**Your AI agent runs a long command once, sees the errors, and reads any other detail from a local file.**

Made for Claude Code, Codex, Antigravity, Cursor and other coding agents that run shell commands. This is a pre-1.0 CLI.

![An AI agent runs npm run lint through FaberSEP Output. The command prints 1,906 lines with three errors in the middle. The agent gets a short result with all three errors and the path of the saved log. In a test, Claude Code on its own ran the command twice. With Output's method it ran once.](https://raw.githubusercontent.com/fabersep/output/main/docs/assets/agent-flow.svg)

## Why AI agents need it

Your agent runs the tests, a build or a linter, and the command prints thousands of lines. The agent does not see all of them.

We tested this with Claude Code. A linter failed with 1,906 lines and three errors in the middle:

1. Claude Code received only the start and the end, about 10,000 of 146,000 characters, and no path to the rest.
2. None of the three errors was in that part.
3. So it ran the same command again, this time saving the output to a file and searching it.

This happened in both tries. With the method Output uses, the first result showed all three errors and the command ran once, also in both tries. See [how this was measured](https://github.com/fabersep/output/blob/main/docs/benchmark.md#claude-code-and-an-error-in-the-middle).

A second run costs time. It can also change data, or hide an error that does not happen every time.

## What we measured

We gave Claude Code eight jobs with long output, two tries each, with and without this method. On its own it ran the commands 47 times. With the method it ran them 26 times. It solved every job both ways.

![Average number of times Claude Code ran the same command per task. Fixing failing tests: 4 on its own, 2.25 with Output's method. Reading a JSON export: 3.5 and 1. Finding linter errors: 1.5 and 1. Reading a service log: 1 and 1.](https://raw.githubusercontent.com/fabersep/output/main/docs/assets/agent-runs.svg)

The gain depends on the job. For a long command that succeeds, such as the service log, Claude Code already saves the output to a file, so there was no difference. This is a small test, and it does not show a lower bill. See the [full results and limits](https://github.com/fabersep/output/blob/main/docs/benchmark.md#how-often-claude-code-runs-the-same-command).

## What Output does

1. The agent runs `faber-output run -- npm run lint` instead of `npm run lint`.
2. Output runs the command once on your computer and saves the long output to a local file. Secrets it recognizes are masked.
3. The agent gets a short result: the exit status, likely error lines with their line numbers, and the file path. A large passing check becomes one `PASS` line.
4. If the agent needs more, it searches the file. The command does not run again.

## Get started

Use Node.js 22 or 24 on Linux or macOS. Run the same install command again to update.

```sh
npm install --global @fabersep/output
```

Then tell your agent to use it:

| Agent | Setup |
| --- | --- |
| Claude Code | `faber-output init --engine claude-code` adds a short instruction to your user `CLAUDE.md`. Add `--preview` to see the change first, or `--undo` to remove it. |
| Codex | `faber-output init --engine codex` prints an instruction for your `AGENTS.md`. |
| Antigravity | `faber-output init --engine antigravity` prints an instruction for `AGENTS.md` or `GEMINI.md`. |
| Cursor | `faber-output init --engine cursor` prints an instruction for your Cursor rules. |

Now ask your agent to run the tests. The [setup page](https://github.com/fabersep/output/blob/main/docs/setup.md) has the details for each agent.

## How it differs from RTK

[RTK](https://github.com/rtk-ai/rtk) is a popular tool with a similar goal: less command output in the agent's context. The two work in different ways.

| | RTK | FaberSEP Output |
| --- | --- | --- |
| How it shortens | A separate filter for each of 100+ known commands. For example, `git diff` gets reduced context and `npm test` shows failures only. | The same rules for every command you wrap: exit status, first and last lines, and likely errors with line numbers. |
| A command it does not know, such as your own script | Passes through unchanged by default. | Works the same way as any other command. |
| The full output | Kept when a command fails or a filter trims a list. The agent reads it with `rtk recall <hash>`. | An ordinary file for every long result, passing or failing, up to a size limit. The agent reads it with the tools it already has, such as `grep`. |
| How the agent uses it | In many agents a hook rewrites commands automatically. | The agent follows a short instruction and calls Output itself. |
| Secrets in text | Masking is listed as an RTK Pro feature. | Recognized patterns are masked before the output is shown or saved. |

**Choose RTK** when your agent runs many short, common commands such as `git` and `ls`, and you want them shortened automatically. **Choose Output** for long tests, builds, linters and your own scripts, when the agent needs to go back to the details of the same run. Use only one of them for each command.

This table follows [RTK's public documentation](https://github.com/rtk-ai/rtk), read on 2 January 2027. We do not claim that Output saves more tokens than RTK.

<a id="reproduce-the-failure"></a>

## Try it without an agent

This command prints 500 lines and fails on purpose. The error is at line 250 and its cause is at line 248.

```sh
faber-output run -- node -e '
  for (let i = 1; i <= 500; i++) {
    console.log(i === 248 ? "Query: unpaid invoices, wait limit 50ms"
      : i === 250 ? "Error: Database timeout" : "Processing " + i);
  }
  process.exitCode = 1;
'
```

The result shows `L250: Error: Database timeout`. Copy the path after `saved:` and read the lines around the error, as an agent would:

```sh
saved='paste the exact saved path here'
sed -n '247,253p' "$saved"
```

## Good to know

- Output itself makes no network or model calls. Your agent may send the text it reads to its model provider.
- Masking can miss secrets. Check a log before you share it.
- The short result can miss an unusual error. The line is still in the saved file, unless the output passed the size limit.
- Run prompts, terminal apps and commands that need input directly, without Output.
- We make no promise about token or cost savings.

## Learn more

- [FAQ](https://github.com/fabersep/output/blob/main/docs/faq.md)
- [How it works and what stays local](https://github.com/fabersep/output/blob/main/docs/how-it-works.md)
- [Commands, settings and troubleshooting](https://github.com/fabersep/output/blob/main/docs/guide.md)
- [Measurements you can reproduce](https://github.com/fabersep/output/blob/main/docs/benchmark.md)
- [Contribute](https://github.com/fabersep/output/blob/main/CONTRIBUTING.md) or [report a security issue](https://github.com/fabersep/output/blob/main/SECURITY.md)

Part of FaberSEP. Free and open source under the [Apache License 2.0](https://github.com/fabersep/output/blob/main/LICENSE).
