---
id: feature.command_output.acceptance_criteria
type: acceptance_criteria
feature: command_output
status: verified
last_updated: 2027-01-01
---

# Command Output — Acceptance Criteria (BDD)

Review and approval are recorded in [prd.md](prd.md). All evidence below must come from the standalone package.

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
| `AC-07` | `FR-02` | Happy Path | Structured previews | Verified | `command_output/AC-07` cases in `test/command-output.test.ts` |
| `AC-08` | `FR-02` | Boundary & Edge Cases | Binary and malformed text | Verified | `command_output/AC-08` cases in `test/command-output.test.ts` |
| `AC-09` | `FR-02` | Boundary & Edge Cases | Mode and truncation behavior | Verified | `command_output/AC-09` cases in `test/command-output.test.ts` |
| `AC-10` | `FR-02` | Happy Path | Concrete failure lines | Verified | `command_output/AC-10` cases in `test/command-output.test.ts` |
| `AC-11` | `FR-02` | Boundary & Edge Cases | Failure context and repeated errors | Verified | `command_output/AC-11` cases in `test/command-output.test.ts` |
| `AC-12` | `FR-03` | Happy Path | Text redaction on both paths | Verified | `command_output/AC-12` cases in `test/command-output.test.ts` |
| `AC-13` | `FR-03` | Boundary & Edge Cases | Interrupted redaction | Verified | `command_output/AC-13` cases in `test/command-output.test.ts` |
| `AC-14` | `FR-03` | Boundary & Edge Cases | Explicit redaction opt-out | Verified | `command_output/AC-14` cases in `test/command-output.test.ts` |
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

- **GIVEN** Large JSON with stderr warnings, NDJSON, and successful Markdown with headings outside fences.
- **WHEN** Run the fixtures.
- **THEN** The card shows the respective bounded shape/sample, counts or outline, and stdout determines type while stderr stays in the capture.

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
- **THEN** Precedence is CLI, project, global, defaults; only supported leading tokens select check mode.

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

- **GIVEN** A synthetic secret is present in output.
- **WHEN** Set the opt-out in config or use --no-redact.
- **THEN** The configured opt-out preserves the fixture bytes and the guidance describes the privacy implications.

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
