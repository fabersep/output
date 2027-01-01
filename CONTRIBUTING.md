# Contributing

Use Node.js 22 or 24 on Linux or macOS. Run `npm ci`, `npm run build`,
`npm test`, and `npm pack --dry-run` before opening a pull request. Setup
tests must use disposable `HOME` and `FABER_USER_HOME` directories.

See [project instructions](AGENTS.md) and the
[command output contract](docs/features/01-command-output/prd.md) for architecture,
behavior changes and acceptance criteria. Use a Conventional Commit PR title.
For bug reports, include the Output and Node versions and a minimal command
using synthetic data. Review output paths, logs, and settings before sharing.
