---
id: feature.command_output.acceptance_criteria
type: acceptance_criteria
feature: command_output
status: in_review
last_updated: 2027-01-02
---

# Command Output — Acceptance Criteria (BDD)

Review and approval are recorded in [prd.md](prd.md). All evidence below must come from the standalone package. Pending scenarios cover the approved masking and mixed-output follow-up and await implementation evidence.

Bootstrap coverage in `test/cli.test.ts` exercises help, version metadata, and invalid arguments in a disposable home. Runner evidence lives in [command-output.test.ts](../../../test/command-output.test.ts). Test names identify the scenarios they exercise. Setup, coexistence and diagnostics evidence is in [setup.test.ts](../../../test/setup.test.ts), using disposable homes.

## 1. Scenario Coverage & Traceability Matrix

| Scenario ID | Requirement | Group | Summary | Status | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `AC-01` | `FR-01` | Happy Path | Small text and empty output | Verified | `command_output/AC-01` cases in `test/command-output.test.ts` |
| `AC-02` | `FR-01` | Boundary & Edge Cases | Requested file reads | Verified | `command_output/AC-02` cases in `test/command-output.test.ts` |
| `AC-03` | `FR-01` | Validation & Error Handling | Missing executable or arguments | Verified | `command_output/AC-03` cases in `test/command-output.test.ts` |
| `AC-04` | `FR-01` | Boundary & Edge Cases | Signals during capture | Verified | `command_output/AC-04` cases in `test/command-output.test.ts` |
| `AC-05` | `FR-02` | Happy Path | Passing check and full-log discovery | Verified | `command_output/AC-05` cases in `test/command-output.test.ts` |
| `AC-06` | `FR-02` | Happy Path | Large text preview | Verified | `command_output/AC-06` cases in `test/command-output.test.ts` |
| `AC-07` | `FR-02` | Happy Path | Clean structured previews and files | Verified | `command_output/AC-07` clean JSON, clean NDJSON and Markdown cases in `test/command-output.test.ts` |
| `AC-08` | `FR-02` | Boundary & Edge Cases | Binary and malformed text | Verified | `command_output/AC-08` cases in `test/command-output.test.ts` |
| `AC-09` | `FR-02` | Boundary & Edge Cases | Mode and truncation behavior | Verified | `command_output/AC-09` cases in `test/command-output.test.ts` |
| `AC-10` | `FR-02` | Happy Path | Concrete failure lines | Verified | `command_output/AC-10` cases in `test/command-output.test.ts` |
| `AC-11` | `FR-02` | Boundary & Edge Cases | Failure context and repeated errors | Verified | `command_output/AC-11` cases in `test/command-output.test.ts` |
| `AC-12` | `FR-03` | Happy Path | Text redaction on both paths | Verified | `command_output/AC-12` cases in `test/command-output.test.ts` |
| `AC-13` | `FR-03` | Boundary & Edge Cases | Interrupted redaction | Verified | `command_output/AC-13` cases in `test/command-output.test.ts`, including protected partials |
| `AC-14` | `FR-03` | Boundary & Edge Cases | Explicit redaction opt-out and warnings | Pending | partial: `command_output/AC-14` cases verify warning content and capture isolation. Warning order is confirmed by source inspection. |
| `AC-15` | `FR-04` | Happy Path | Config precedence and check rules | Verified | `command_output/AC-15` cases in `test/command-output.test.ts` |
| `AC-16` | `FR-04` | Validation & Error Handling | Invalid settings | Verified | `command_output/AC-16` cases in `test/command-output.test.ts` |
| `AC-17` | `FR-04` | Boundary & Edge Cases | Cap, draining and working memory | Verified | `command_output/AC-17` cases for byte limits, cap and drain, and relative peak RSS |
| `AC-18` | `FR-04` | Happy Path | Safe storage root | Verified | `command_output/AC-18` cases in `test/command-output.test.ts` |
| `AC-19` | `FR-04` | Validation & Error Handling | Unavailable or unsafe storage | Verified | `command_output/AC-19` cases in `test/command-output.test.ts` |
| `AC-20` | `FR-04` | Boundary & Edge Cases | Concurrent retention | Verified | `command_output/AC-20` cases in `test/command-output.test.ts` |
| `AC-21` | `FR-05` | Happy Path | Explicit and reversible setup | Verified | `command_output/AC-21` cases in `test/setup.test.ts` |
| `AC-22` | `FR-05` | Validation & Error Handling | Setup conflict or edit | Verified | `command_output/AC-22` cases in `test/setup.test.ts` |
| `AC-23` | `FR-05` | Happy Path | Manual host guidance | Verified | `command_output/AC-23` cases in `test/setup.test.ts` |
| `AC-24` | `FR-05` | Happy Path | Read-only diagnostics | Verified | `command_output/AC-24` cases in `test/setup.test.ts` |
| `AC-25` | `FR-05` | Boundary & Edge Cases | Coexistence and migration | Verified | `command_output/AC-25` cases in `test/setup.test.ts` |
| `AC-26` | `FR-02` | Validation & Error Handling | Failed structured stdout with stderr | Verified | `command_output/AC-26` failed JSON and NDJSON with matching stderr in `test/command-output.test.ts` |
| `AC-27` | `FR-02` | Happy Path | Successful structured stdout with stderr | Verified | `command_output/AC-27` early warning, whitespace, final fragment and wrapper-warning cases in `test/command-output.test.ts` |
| `AC-28` | `FR-02`, `FR-04` | Boundary & Edge Cases | Cap and interruption with partial diagnostics | Verified | `command_output/AC-28` capped, interleaved and interrupted captures in `test/command-output.test.ts` |
| `AC-29` | `FR-02`, `FR-04` | Validation & Error Handling | Mixed capture without a finalized file | Verified | `command_output/AC-29` unsafe storage and finalization failure in `test/command-output.test.ts` |
| `AC-30` | `FR-03`, `FR-04` | Boundary & Edge Cases | Masking authority and compatibility | Verified | `command_output/AC-30` masking authority, invalid settings and protected partials in `test/command-output.test.ts` |
| `AC-31` | `FR-05` | Boundary & Edge Cases | Doctor reports masking and source | Verified | `command_output/AC-31` configured policy and invalid settings cases in `test/setup.test.ts` |
| `AC-32` | `FR-03` | Boundary & Edge Cases | Ambiguous counters and numeric credentials | Verified | `command_output/AC-32` counter and protected partial cases in `test/command-output.test.ts` |
| `AC-33` | `FR-02`, `FR-03` | Boundary & Edge Cases | Binary stdout and stderr policy | Verified | `command_output/AC-33` binary stderr policy, plus AC-08 verbatim binary, AC-17 shared cap and AC-20 paired retention in `test/command-output.test.ts` |
| `AC-34` | `FR-02`, `FR-03`, `FR-04` | Boundary & Edge Cases | Short mixed output and legacy captures | Verified | `command_output/AC-34` short mixed output, threshold boundaries and legacy capture in `test/command-output.test.ts` |

## 2. Detailed BDD Scenarios

### Group A: Happy Path

#### Scenario AC-01: Small text and empty output

- **GIVEN** A direct child emits mixed small text with ANSI or emits nothing.
- **WHEN** The child exits with a chosen status.
- **THEN** Cleaned output passes through without framing or writes, and the exact status is kept.

#### Scenario AC-05: Passing check and full-log discovery

- **GIVEN** A successful large recognized check in a nested project directory.
- **WHEN** Run once.
- **THEN** A single PASS line has status, counts, elapsed time and an unambiguous path, whose contents match the retained cleaned output.

#### Scenario AC-06: Large text preview

- **GIVEN** A large general command has a long line in the head and a distinct tail.
- **WHEN** Run in general mode.
- **THEN** The card has bounded head and tail, line clipping and a targeted-read hint, and the saved lines stay whole within cap.

#### Scenario AC-07: Structured previews

- **GIVEN** Separate large valid JSON and multi-record NDJSON stdout fixtures without stderr, and genuine successful Markdown with headings outside fences.
- **WHEN** Run the fixtures in general mode and repeat clean structured output in check mode with exit 0 and a nonzero exit.
- **THEN** The card shows the respective bounded shape/sample, counts or outline. The finalized JSON parses as one document and the NDJSON parses one record per nonempty line using the existing `.json` extension. A successful uncapped clean check with a finalized file prints one PASS line. A failed clean structured check reports the exact failure and labels any sample as stdout.

#### Scenario AC-10: Concrete failure lines

- **GIVEN** A failing test log has generic failure mentions before late real diagnostics and a TAP line with Markdown-like headings.
- **WHEN** Run once.
- **THEN** The bounded text card prioritizes concrete diagnostics with line numbers and has a tail of at least ten lines, with no Markdown outline.

#### Scenario AC-12: Text redaction on both paths

- **GIVEN** Small and large outputs contain supported secret patterns and an ordinary assignment.
- **WHEN** Run with default redaction.
- **THEN** The secret values are absent from printed and saved text, ordinary identifiers survive, small output writes nothing, and the card reports the count when positive.

#### Scenario AC-15: Config precedence and check rules

- **GIVEN** Distinct global and root values, a CLI override, and configured additions and removals.
- **WHEN** Run a matrix of basename, recognized prefix, colon suffix and later-argument variants.
- **THEN** For non-masking settings, precedence is CLI, project, user, then defaults. Only supported leading tokens select check mode. See AC-30 for masking.

#### Scenario AC-18: Safe storage root

- **GIVEN** A fresh nested repo and a non-Git working directory.
- **WHEN** Offload in each directory.
- **THEN** A self-ignoring private log directory is created at the intended root before the write, with restrictive permissions.

#### Scenario AC-21: Explicit and reversible setup

- **GIVEN** A throwaway Claude Code home with unrelated user guidance.
- **WHEN** Preview, apply twice and undo.
- **THEN** Preview writes nothing, apply adds one owned block, and undo removes only that block while preserving user content.

#### Scenario AC-23: Manual host guidance

- **GIVEN** A clean home for Codex, Cursor or Antigravity.
- **WHEN** Request setup guidance.
- **THEN** The tool gives engine-specific explicit-run instructions without editing rules or installing a hook.

#### Scenario AC-24: Read-only diagnostics

- **GIVEN** Independent Output and Atlas settings, stale or suspicious partials and unsafe ignore settings.
- **WHEN** Run doctor and compare filesystem snapshots.
- **THEN** Doctor reports actionable relevant findings, explains manual checks, and writes nothing.

#### Scenario AC-27: Successful structured stdout with stderr

- **GIVEN** A successful recognized check offloads valid JSON or NDJSON and emits a warning on child stderr. Separate cases emit a final stderr fragment without a newline, whitespace only, or a wrapper notice with clean child stderr.
- **WHEN** Run each case in check mode.
- **THEN** Child stderr yields a successful card and one combined `.log`. The card presents useful bounded stderr and warns about loss of recoverability. A retained final stderr fragment has a file reference only if it is a complete line at that saved position. Whitespace alone still triggers the combined format. A wrapper notice alone keeps the clean structured file and PASS.

### Group B: Boundary & Edge Cases

#### Scenario AC-02: Requested file reads

- **GIVEN** A direct recognized read command returns text above 40 lines within its byte budget.
- **WHEN** Run auto, then test a size above the budget, binary and both explicit modes.
- **THEN** Auto keeps the eligible text without a log, the other cases use ordinary thresholds, and the larger byte setting wins.

#### Scenario AC-04: Signals during capture

- **GIVEN** An active POSIX child has emitted enough text to start a partial.
- **WHEN** Send SIGTERM or SIGINT to the wrapper.
- **THEN** The child receives the signal, the finalized capture is available, and the interrupted result exits 143 or 130.

#### Scenario AC-08: Binary and malformed text

- **GIVEN** Binary stdout with early magic or NUL and redaction-worthy stderr, and a text fixture with invalid UTF-8 alone.
- **WHEN** Run the fixtures.
- **THEN** Binary stdout is verbatim within cap and has a redacted stderr companion and no raw preview, while malformed text keeps raw non-redacted bytes and previews replacement characters.

#### Scenario AC-09: Mode and truncation behavior

- **GIVEN** A large unknown passing check and recognized failing or capped commands, including truncated JSON.
- **WHEN** Run explicit check, general and auto variants.
- **THEN** Only uncapped successful offloaded text checks get PASS, truncated JSON falls back to text, and capped or failing results show a card.

#### Scenario AC-11: Failure context and repeated errors

- **GIVEN** A failure has repeated diagnostics under the same heading, identical text under distinct files, named failed tests, and a final matching summary.
- **WHEN** Run once.
- **THEN** Repeated matches in one context appear once with count, distinct contexts stay separate, relevant headings appear once, and the final matching summary is kept.

#### Scenario AC-13: Interrupted redaction

- **GIVEN** A large active run emits secrets across chunk and long-line boundaries and a multiline private-key fixture.
- **WHEN** Kill the wrapper after partial writes.
- **THEN** No supported fixture secret is present in any persisted partial and no secret argument is surfaced in its name or display label.

#### Scenario AC-14: Explicit redaction opt-out

- **GIVEN** A child writes a synthetic sensitive assignment as short output and as an offload, and another child emits no output.
- **WHEN** Run once per fixture with a user opt-out and no strengthening project setting, then with `--no-redact` and project masking on.
- **THEN** The opt-out preserves the fixture value in child output and retained text where applicable. Wrapper stderr warns before the child starts and identifies user config or the flag. The warning omits the synthetic value and does not enter stdout, the saved file, or child capture counts. Short and empty runs create no log and preserve the child status.

#### Scenario AC-17: Cap, draining and working memory

- **GIVEN** A 20 MiB single line followed by sentinel output, a reduced total limit without explicit cap, and a nonzero child status.
- **WHEN** Run and measure peak growth against the same Node runtime baseline.
- **THEN** The derived cap stays within the total, stored bytes stop at the cap, the sentinel and exit status survive, unavailable line ranges are marked, and memory growth stays bounded as output grows.

#### Scenario AC-20: Concurrent retention

- **GIVEN** Over-limit finished logs, a binary and its stderr companion, concurrent writers, a dead partial, an aged ambiguous partial, and unrelated files.
- **WHEN** Complete parallel runs and prune.
- **THEN** Oldest owned finished captures are removed as groups, current paths and active or ambiguous partials survive, provably dead owned partials are removed, and unrelated files survive.

#### Scenario AC-25: Coexistence and migration

- **GIVEN** A project has existing Atlas configuration, logs and guidance.
- **WHEN** Run Output explicitly and exercise setup preview and supported undo.
- **THEN** Output state stays in its namespace, Atlas files are unchanged, and documentation explains manual config copying and guidance selection.

#### Scenario AC-28: Cap and interruption with partial diagnostics

- **GIVEN** Both child streams produce bytes. Structured stdout crosses the capture cap. A diagnostic is fully retained, another is only partly retained or ends beyond the cap, and a third arrives after the cap. A separate mixed run is interrupted while a partial exists.
- **WHEN** Run the capped fixture to completion and interrupt the active fixture with SIGTERM.
- **THEN** The capped and interrupted results show bounded stderr first and preserve the respective child status and exit 143. Finalized mixed files use `.log` within the existing cap. Only complete retained diagnostics link to their exact combined-file lines. Partial or absent lines are marked unavailable. The wrapper reports only finalized paths and never presents an interrupted sample as a result.

#### Scenario AC-30: Masking authority and compatibility

- **GIVEN** User and project settings independently take absent, true and false values, with and without the per-run flag. Each valid case emits a synthetic sensitive assignment on short and offloaded paths. Invalid values in either file are separate cases.
- **WHEN** Run each combination.
- **THEN** The first applicable decision in the table governs printed and stored text. An explicit project false always produces an ignored-setting warning. Effective off always produces its source warning. Config files are not rewritten. An invalid value causes exit 2, names the invalid setting and creates neither the child's spawn marker nor a log.

| First applicable input | Masking | Effective source |
| :--- | :--- | :--- |
| `--no-redact` | Off | Per-run flag |
| Project true | On | Project config |
| User true | On | User config |
| User false | Off | User config |
| No applicable explicit input | On | Default |

#### Scenario AC-31: Doctor reports masking and source

- **GIVEN** An otherwise healthy project and disposable home with each configured outcome in AC-30 and a separate malformed config case.
- **WHEN** Run doctor from a nested project directory.
- **THEN** Doctor reports state and source, warns when off or when project false was ignored, and describes the per-run and binary limits. Invalid config yields unresolved masking and an actionable warning. Any WARN exits 1 and clean cases exit 0. Filesystem snapshots match before and after doctor.

#### Scenario AC-32: Ambiguous counters and numeric credentials

- **GIVEN** Text includes bare decimal `tokens` and `TokenCount` fields, numeric sensitive assignments such as `API_TOKEN` and `PASSWORD`, a nonnumeric credential and an ordinary `items: 42` counter. Fixtures cover both child streams, short runs, offloads and a persisted partial.
- **WHEN** Run with masking enabled, including a fixture with a supported secret across chunks.
- **THEN** Ambiguous token counters and recognized credential values are absent from all printed and persisted text. The ordinary counter is unchanged. A displayed redaction count includes the token-counter replacements and does not count ordinary values.

#### Scenario AC-33: Binary stdout and stderr policy

- **GIVEN** Binary stdout and text stderr with a synthetic sensitive assignment.
- **WHEN** Run with defaults and repeat with the per-run opt-out.
- **THEN** The bounded binary file remains verbatim and the card exposes metadata without raw binary content. The stderr companion and preview follow effective masking in each run. The opt-out warning is on wrapper stderr. Binary and companion retain their existing paired retention and shared cap.

#### Scenario AC-34: Short mixed output and legacy captures

- **GIVEN** Short structured stdout with stderr and fixtures at and above configured byte and line thresholds, including multibyte characters. An existing mixed `.json` file is present below retention limits.
- **WHEN** Run with valid masking configuration and thresholds.
- **THEN** Output within both limits passes through without a log or a card. Output above either limit follows offload rules. The existing mixed file remains readable as text with its original name and bytes, and is subject to normal retention.

### Group C: Validation & Error Handling

#### Scenario AC-03: Missing executable or arguments

- **GIVEN** A missing command or a name absent from PATH.
- **WHEN** Invoke run.
- **THEN** Usage exits 2 or spawn failure exits 127, with stderr and no log.

#### Scenario AC-16: Invalid settings

- **GIVEN** A negative threshold, invalid mode, or explicit cap above the total.
- **WHEN** Run with a child that would create a marker.
- **THEN** The diagnostic names the invalid key or keys, exits 2, and neither the marker nor log directory is created.

#### Scenario AC-19: Unavailable or unsafe storage

- **GIVEN** Home, filesystem root, unwritable or symlinked storage, a weak ignore file, or an injected write failure.
- **WHEN** Run a large failing command for each fixture.
- **THEN** An in-memory result warns, no unsafe write or misleading saved path occurs, and the child status is preserved.

#### Scenario AC-22: Setup conflict or edit

- **GIVEN** Fixtures cover Atlas wrapping, malformed config and edited owned guidance.
- **WHEN** Preview or apply setup, or undo edited guidance.
- **THEN** Output reports the conflict or ambiguity and leaves shared files intact.

#### Scenario AC-26: Failed structured stdout with stderr

- **GIVEN** An offloaded JSON array sampled as successful records and child stderr with a concrete failure after generic notices, plus an equivalent NDJSON case.
- **WHEN** Each child exits 42.
- **THEN** A FAIL card exits 42 and shows bounded concrete stderr before any general context, with no structured sample. One finalized `.log` contains the captured streams in best-effort arrival order. The card reports possible loss of recoverability and its file references resolve to the actual combined lines.

#### Scenario AC-29: Mixed capture without a finalized file

- **GIVEN** A mixed structured run with useful stderr and either unsafe storage or a failure during capture finalization.
- **WHEN** The child exits with a chosen nonzero status.
- **THEN** The bounded in-memory card shows the diagnostic first, reports the storage failure and marks diagnostics as preview-only. It contains no nonexistent path or file line references and preserves the child status.
