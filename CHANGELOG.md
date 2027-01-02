# Changelog

## [0.1.2](https://github.com/fabersep/output/compare/v0.1.1...v0.1.2) (2027-01-02)


### Bug Fixes

* stop checking for the former Atlas output wrapper ([#19](https://github.com/fabersep/output/issues/19)) ([2b562d0](https://github.com/fabersep/output/commit/2b562d0397d02873ef6cc085c5bbd3449ec240c7))

## [0.1.1](https://github.com/fabersep/output/compare/v0.1.0...v0.1.1) (2027-01-02)


### Bug Fixes

* honor trusted masking preferences ([#11](https://github.com/fabersep/output/issues/11)) ([cbe4f30](https://github.com/fabersep/output/commit/cbe4f305a9ad4d49a5c17ba9af3f01278b9ae53e))
* report effective text masking in doctor ([#13](https://github.com/fabersep/output/issues/13)) ([63760ea](https://github.com/fabersep/output/commit/63760ea5f2b62c49e5ac9d113cd9c436d7965db9))
* surface stderr for mixed structured output ([#14](https://github.com/fabersep/output/issues/14)) ([267b864](https://github.com/fabersep/output/commit/267b8644d2a21844104cecdbb5783214ca00c4e3))

## 0.1.0

First public release of FaberSEP Output.

- Run non-interactive commands explicitly and preserve their exit status.
- Get a compact result for long output, useful middle-of-output errors, and a
  path to the local capture.
- Bound capture and retention, and redact recognized secrets in text.
- Preview, apply, or undo optional Claude Code guidance. Print manual
  instructions for Codex, Cursor, and Antigravity.
- Check configuration, storage, retention, and detectable Atlas conflicts
  with read-only diagnostics.
- Support Node.js 22 and 24 on Linux and macOS.
