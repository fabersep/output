# Contributing

Use Node.js 22 or 24 on Linux or macOS. Run `npm ci`, `npm run build`,
`npm test`, and `npm pack --dry-run` before opening a pull request. Setup
tests must use disposable `HOME` and `FABER_USER_HOME` directories.

See [project instructions](AGENTS.md) and the
[command output contract](docs/features/01-command-output/prd.md) for architecture,
behavior changes and acceptance criteria. Use a Conventional Commit PR title.
For bug reports, include the Output and Node versions and a minimal command
using synthetic data. Review output paths, logs, and settings before sharing.

## Releases

Use Conventional Commit titles for squash merges. Release Please opens a
release pull request from eligible commits on `main` and updates the version,
lockfile and changelog. On the release pull request, select **Approve workflows
to run** if GitHub asks for approval. Review the version and CI results before
merging it.

Configure [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/)
under the package settings. Use GitHub Actions, organization `fabersep`,
repository `output`, and workflow `release.yml`. Leave the environment empty
and allow `npm publish`.

After the release pull request merges, the release workflow tests the release
commit and publishes it to npm. To recover from a transient failure, rerun the
workflow for that commit. If the npm version already exists, the workflow checks
the tag and release and creates only missing records. If it reports a commit
mismatch, compare the registry metadata, tag and release commit before making
changes. Publish corrections as a new version.
