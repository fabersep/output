# FaberSEP Output

[![npm version](https://img.shields.io/npm/v/@fabersep/output)](https://www.npmjs.com/package/@fabersep/output)
[![CI](https://github.com/fabersep/output/actions/workflows/ci.yml/badge.svg)](https://github.com/fabersep/output/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/fabersep/output/blob/main/LICENSE)

**Get a short result from a long command and a local file you can search for details.**

A failed check can bury the useful line in hundreds of records. FaberSEP Output preserves the child’s exit status, surfaces likely diagnostics, and gives you the path to the same run. This is a pre-1.0 CLI.

![A 500-line command exits 1. Its preview shows a database timeout at line 250. Reading lines 247 through 253 of the saved log reveals the query and wait limit at line 248.](https://raw.githubusercontent.com/fabersep/output/main/docs/assets/middle-error.svg)

## When to use it

| If you want to… | Use… |
| --- | --- |
| Read a short result or use a command interactively | The command directly |
| Filter text whose matching lines you already know | Your usual shell filter |
| Inspect long output, with likely errors surfaced on failure | `faber-output run` and the saved file |

## Get started

Use Node.js 22 or 24 on Linux or macOS. Run the same install command again to update.

```sh
npm install --global @fabersep/output
faber-output --version
```

Wrap a direct, non-interactive command after `--`. Small text results pass through after cleanup. Large eligible passing checks return a PASS line with a path. Other offloaded results get a preview.

## Reproduce the failure

Run this in a disposable project directory. It emits 500 lines and deliberately exits 1.

```sh
faber-output run -- node -e '
  for (let i = 1; i <= 500; i++) {
    console.log(i === 248 ? "Query: unpaid invoices, wait limit 50ms"
      : i === 250 ? "Error: Database timeout" : "Processing " + i);
  }
  process.exitCode = 1;
'
```

The preview shows `L250: Error: Database timeout`. Copy the exact path from `saved:` and read seven lines from the same file.

```sh
saved='paste the exact saved path here'
sed -n '247,253p' "$saved"
```

Line 248 reveals `Query: unpaid invoices, wait limit 50ms`. The second command reads the file created by the first invocation.

## Use it for daily checks

```sh
faber-output run -- npm test
faber-output doctor
```

Run the first command from a project with an npm test script. A large passing check with a saved, uncapped capture usually returns one line. Doctor reports the configured masking state, storage, and detectable conflicts. Use the producer directly for interactive commands, pipelines, or structured exports that need separate streams.

The packed executable passed the Linux and macOS CI matrix with Node.js 22 and 24. The [package evidence](https://github.com/fabersep/output/blob/main/docs/benchmark.md) gives reproducible byte counts and limits. Output keeps its own processing local. Review stored text before sharing it.

## Learn more

- [FAQ](https://github.com/fabersep/output/blob/main/docs/faq.md) for shell tools, agents, exports, retention, and uninstall.
- [How it works](https://github.com/fabersep/output/blob/main/docs/how-it-works.md) for capture and privacy boundaries.
- [Command guide](https://github.com/fabersep/output/blob/main/docs/guide.md) for configuration and troubleshooting.
- [Optional agent setup](https://github.com/fabersep/output/blob/main/docs/setup.md) for Claude Code guidance and manual instructions for Codex, Cursor, and Antigravity.
- [Contribute](https://github.com/fabersep/output/blob/main/CONTRIBUTING.md) or [report a security issue](https://github.com/fabersep/output/blob/main/SECURITY.md).

Part of FaberSEP. Free and open source under the [Apache License 2.0](https://github.com/fabersep/output/blob/main/LICENSE).
