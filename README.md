# FaberSEP Output

[![npm version](https://img.shields.io/npm/v/@fabersep/output)](https://www.npmjs.com/package/@fabersep/output)
[![CI](https://github.com/fabersep/output/actions/workflows/ci.yml/badge.svg)](https://github.com/fabersep/output/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/fabersep/output/blob/main/LICENSE)

**Get a short result from a long command and a local file you can search for the details.**

Run a test, build, or query through `faber-output`. It preserves the child’s exit status, shows useful failure lines, and reports where it saved the captured output. This is a pre-1.0 CLI.

![A passing test run prints one PASS line with a path to its saved local output.](https://raw.githubusercontent.com/fabersep/output/main/docs/assets/output-flow.svg)

## Why it exists

A build can print hundreds of lines, with the useful error buried in the middle. If you or your coding agent pipe the output through a filter, you may need a second run to see a detail the filter discarded. Output captures the original invocation up to a configurable limit. The preview points to failure lines and a file you can inspect from the same run.

## When to use it

| If you want to… | Use… |
| --- | --- |
| Read a short result or use a command interactively | The command directly |
| Filter text whose matching lines you already know | Your usual shell filter |
| Inspect long output, with useful errors surfaced on failure | `faber-output run` and the saved file |

Output accepts a command and its arguments after `--`. Apply shell pipelines, redirects, or command chains yourself. Terminal UI programs, prompts, and commands that require stdin belong outside the wrapper.

## What was verified

The packaged executable was exercised on macOS and Ubuntu with Node.js 22 and 24. A clean install can show a bounded result for a long non-test command and surface a middle error from a failed command while preserving its exit status. The [package evidence](https://github.com/fabersep/output/blob/main/docs/benchmark.md) includes the exact commands and byte counts. The examples use synthetic text and measure CLI output only.

## Get started

Use Node.js 22 or 24 on Linux or macOS. Install FaberSEP Output from npm. Run the same install command to get the latest release.

```sh
npm install --global @fabersep/output
faber-output --version
faber-output run -- npm test
```

Run the last command from a project with an npm test script. A short result passes through after cleanup and masking. A large passing check with a saved capture prints a PASS line and a path. A large failing check prints an exit status, a preview, and useful error lines when recognized. Use the exact path in the result to inspect the retained text with `grep -n` or `sed -n`. The [guide](https://github.com/fabersep/output/blob/main/docs/guide.md) has a walkthrough for cases such as an unwritable log directory or a truncated capture.

For example, when a failure points to line 140, read a small range around that line in the saved file. The path is printed by Output and can be used by ordinary terminal tools. The file may contain sensitive text. Masking covers recognized patterns, and the capture limit can leave later lines outside the file. See [privacy and storage](https://github.com/fabersep/output/blob/main/docs/guide.md#privacy-and-storage) for the defaults and limits.

Installation and explicit runs can be used without agent setup. Claude Code users can preview an optional guidance block in their user `CLAUDE.md`. Apply it by running the same command without `--preview`. Undo removes the intact managed block, while leaving unrelated instructions and project logs in place. Codex, Cursor, and Antigravity get copyable manual guidance. See [setup and Atlas coexistence](https://github.com/fabersep/output/blob/main/docs/setup.md).

## Everyday commands

| You want to | Run |
| --- | --- |
| Capture a build or test | `faber-output run -- npm test` |
| Preview Claude Code setup | `faber-output init --engine claude-code --preview` |
| Remove managed Claude Code guidance | `faber-output init --engine claude-code --undo` |
| Print manual guidance for Codex | `faber-output init --engine codex` |
| Check settings, storage, and detectable Atlas conflicts | `faber-output doctor` |

## Learn more

- [How it works and what stays local](https://github.com/fabersep/output/blob/main/docs/how-it-works.md)
- [Commands, configuration, privacy, and troubleshooting](https://github.com/fabersep/output/blob/main/docs/guide.md)
- [Reproduce the package examples](https://github.com/fabersep/output/blob/main/docs/benchmark.md)
- [Contribute](https://github.com/fabersep/output/blob/main/CONTRIBUTING.md) or [report a security issue](https://github.com/fabersep/output/blob/main/SECURITY.md)

Part of FaberSEP. Free and open source under the [Apache License 2.0](https://github.com/fabersep/output/blob/main/LICENSE).
