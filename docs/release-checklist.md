# First-release checklist

This checklist describes verification and release review for the first npm
publication. [Package evidence](benchmark.md) covers the development tarball.

## Before release review

- [x] Review the package manifest, tarball allowlist, license and attribution.
- [x] Run a clean install, build, test suite and npm audit.
- [x] Install the actual tarball into a disposable prefix and home without
  Atlas. Exercise short output, non-test offload, middle failure, and exact
  status and saved path.
- [x] Check Claude Code preview, apply, repeat and undo with file fixtures.
  Check manual instructions, doctor, Atlas conflict handling and uninstall.
  Confirm project captures remain after package removal.
- [x] Check Linux and macOS on Node.js 22 and 24 in CI.
- [x] Review tracked files, commit history and email metadata, issues and pull
  requests for private information. Verify documentation links.
- [ ] Confirm the owner’s first-use flow and Claude Code guidance loading in
  a real client before claiming live compatibility. Check the client’s
  `/memory` view in a disposable setup. Manual guidance output was tested;
  verify any named host version before adding a compatibility claim.
- [ ] Complete the repository settings and privacy review for public launch,
  including public visibility, metadata, default-branch rules, security
  reporting and the repository’s social preview.

## Before publishing

- [ ] Record the owner’s publication decision. Prepare the initial version,
  changelog and final registry installation instructions through the release
  PR. Confirm the registry package name before publication.
- [ ] On the exact release commit, repeat CI, package-content inspection,
  audit and clean-tarball install, use, undo and uninstall. Record the commit
  and tarball integrity. Check all platforms named as supported.
- [ ] Publish the approved first npm version, tag the release commit, and
  create its GitHub release. Set up release automation and trusted publishing
  as a separate follow-up for subsequent versions.

## After publication

- [ ] Repeat the clean install and first result through the npm registry.
- [ ] Check the signed-out GitHub and npm README, links and package metadata,
  then prepare any owner-approved announcement.
