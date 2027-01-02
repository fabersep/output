---
id: feature.command_output.prd
type: prd
feature: command_output
status: in_review
last_updated: 2027-01-02
---

# Command Output — Product Requirements Document (PRD)

Verification lives in [acceptance_criteria.md](acceptance_criteria.md). The review record covers the approved standalone baseline. The follow-up decisions in section 7 are settled. The review record covers the waiver and approval for the revised FR-02–05 and their acceptance scenarios. The acceptance matrix tracks implementation evidence by scenario. Runtime evidence for the standalone runner is tracked in the acceptance matrix. Setup and diagnostics evidence is linked there as well.

The package entry point provides `--help` and `--version` independently of command execution or engine setup. See the [architecture](../../architecture.md#9-public-interfaces-contracts--versioning) for the CLI contract.

## 1. Capability Scope Matrix

| Capability | Target Release | Priority | Primary User / Caller | Status |
| :--- | :--- | :--- | :--- | :--- |
| Explicit runner and full-log discovery | First release | P0 | Developer / coding agent | Draft |
| Preview, redaction, and bounded storage | First release | P0 | Developer / coding agent | Draft |
| Explicit setup, undo and diagnostics | First release | P0 | Developer | Implemented |
| Mixed-output diagnostics and masking authority | Follow-up | P0 | Developer / coding agent | In Progress |

### Checked Concerns

| Concern | Mark | Evidence or Reason |
| :--- | :--- | :--- |
| Standalone support and test evidence | GAP-01 | Standalone baseline evidence is linked in the acceptance matrix. The follow-up scenarios await implementation evidence. |
| Automated host hooks, Scout, Quiet Tests and metrics | None | Compared Atlas feature 05 and its setup source. Deferred for this release. |
| Cross-user or hosted storage | N/A | Project-local files used by the invoking user. |

## 2. Problem Statement & Value

### 2.1 Problem

Verbose commands hide useful information or overwhelm an agent's context. Shell-side filters can discard useful lines and make a rerun necessary.

### 2.2 Expected Outcome

Small output is printed directly. Large output produces a compact result and a path to locally retained data. Useful failure lines point directly into the saved text wherever those bytes were retained.

### 2.3 Expected Scale

Planning assumptions are one local project per invocation, occasional multi-megabyte or single-line output, and several concurrent commands per project. Defaults retain 20 finished files and 20 MiB across finished files after runs settle. The preview and working memory remain bounded even when the child produces far more.

## 3. Explicit Non-Goals

- **NG-01:** Interactive TTY commands, shell expression parsing, automatic command rewrites, prompt hooks, and chain or pipe capture as a structured feature.
- **NG-02:** Log Scout, Atlas Scout preferences, Quiet Tests, metrics, export and share cards.
- **NG-03:** LLM service calls, telemetry, embedded search index, and MCP execution.
- **NG-04:** Writes to any Atlas configuration, logs, or hooks (owner).

## 4. Functional Requirements

### FR-01: Explicit execution
- `faber-output run [options] -- <command> [args...]` spawns a child directly in the caller's directory with inherited environment and closed input. Argument boundaries are preserved. Capture combines stdout and stderr in best-effort arrival order for text.
- Preserve the child's status, or return `128 + signal` on supported POSIX signals. Forward SIGINT/SIGTERM and finalize capture with an interruption notice. Missing command or invalid config exits 2. Spawn failure exits 127. These validation and spawn failures write no log.
- Cleaned text within both 40 lines and 4096 bytes passes directly through with no writes. In auto mode, direct `cat`, `head`, `tail`, `nl`, and `sed` text uses the larger of `max_read_bytes` (30,000 by default) and `max_bytes` regardless of line count. Binary, larger reads and explicit modes follow ordinary rules. Empty output preserves status with no framing or writes.

### FR-02: Preview and log discovery
- For uncapped, saved, successful text checks that do not require a mixed-output card, print one PASS line with exit status, line and byte counts, elapsed time, redaction count when positive, safe command label and path. `--mode auto|check|general` selects classification. Emit a card for other offloads and interruptions, and for capped successes. Include status, size, type, applicable warning and every available path. Use an unambiguous path discoverable from nested directories. When storage fails, omit any nonexistent path.
- Detect content from stdout. Use bounded head/tail for text, shape and sample for JSON/NDJSON, and an outline for successful Markdown with at least two headings outside fences. JSON classification parses at most 2 MiB of stdout or the lower capture cap. Malformed or truncated JSON falls back to text. Binary magic or NUL in the first 8 KiB triggers metadata-only preview, verbatim stdout within cap, and an independently redacted stderr companion if present. Invalid UTF-8 alone remains text and is saved without replacement outside cleaned/redacted regions.
- For offloaded JSON or NDJSON stdout with any child stderr bytes, including whitespace, trailing fragments, or bytes seen only after the cap, retain a single combined `.log` and emit a card even for a successful recognized check. Wrapper notices do not count as child stderr. Keep the existing best-effort capture order. Report in the card that the streams were combined and that the original structured stdout may be unrecoverable. Users who need a machine-readable export should run the producer directly with separate stdout and stderr.
- In a mixed card show bounded, cleaned stderr diagnostics first. Prefer concrete errors on failure and warnings on success, with a bounded stderr excerpt as fallback. Omit structured samples from mixed cards. Keep stderr priority if a capture or analysis limit prevents classification and the available stdout prefix starts with a JSON object or array after optional whitespace. Use text fallback for incomplete or invalid structured content. On failure with clean structured stdout, present the failed status first and label any sample as stdout, separate from failure diagnostics.
- For recognized JSON or NDJSON stdout with no child stderr, keep the existing structured preview, filename extension and check-mode behavior when the finalized cleaned text is valid in that format. Capped, incomplete or invalid retained text uses `.log`. The extension describes the file contents and does not indicate command success.
- A failing text or TAP run gets a text card even with Markdown-like headings. Select up to ten useful matching errors, prioritizing concrete diagnostics over generic failure mentions. Collapse repeats within the same context, show counts and source line numbers, associate file or failed-test headings, and retain the final matching summary when present. Preserve display order by source line. Defaults are five head and five tail lines, with a failure tail of at least ten. Clamp displayed lines to 200 characters by default with visible clipping.
- Every saved path is accompanied by targeted read/search guidance, with no delegation dependency. Offloaded text retains captured content except for ANSI cleanup, redaction and capture caps. Give file line references only for complete lines at their actual saved positions, including complete final lines without a newline. Mark diagnostics as unavailable in the file if the capture clipped them, they were unsaved, or they are preview-only, including when finalization fails. Display clipping alone does not invalidate a reference to a fully retained line. Preserve the child status through caps, storage failure and interruption.

### FR-03: Redaction and sensitive storage
- Text redaction defaults on and applies to both display and persistence before any disk write, including partials. Cover known token patterns, URL credentials, PEM private key blocks and anchored sensitive assignments, across chunk and long-line boundaries. Preserve ordinary identifiers and report the replacement count where a summary or card is emitted.
- A valid per-run `--no-redact` overrides the configured policy. Otherwise project `redact_secrets: true` enables masking, then an explicit user setting applies, then the enabled default. Project `redact_secrets: false` is accepted and ignored. Report one actionable wrapper warning for the ignored project value and one for effective masking off, as applicable, on stderr before spawn. Identify the source of effective masking off (user config or per-run flag) without echoing command arguments, output, or config contents. This applies to short and empty runs as well as offloads.
- Keep conservative matching for ambiguous token-like assignments, including bare decimal values on labels such as `tokens` and `TokenCount`. Mask numeric credentials as well as nonnumeric credentials. Document that ordinary token counters may be hidden and that a trusted producer run directly is the route to original counters. Masking is pattern-based and cannot identify every secret.
- Binary stdout is outside text redaction and retains its binary path and metadata-only preview. Apply the same effective text policy to its stderr companion and to displayed stderr. Keep argument values out of log names and display labels.

### FR-04: Configuration, limits and retention
- For settings other than `redact_secrets`, precedence is CLI over root `.faber-output.json` over `$FABER_USER_HOME/.faber/output/config.json` (default home fallback) over defaults. Resolve masking as specified in FR-03. Validate each config layer, including a project masking value that would be ignored. Reject invalid values, mode or cap relations before running the child or writing files. Config layers are regular JSON files up to 64 KiB, and sizes must resolve to at least one byte. Check rules match executable/subcommand tokens, allow one recognized runner prefix and applicable colon variants, and ignore later arbitrary arguments. Retain Atlas's built-in check list with explicit additions and removals in Output config.
- Use the detected Git worktree root, or caller directory outside Git. Reject home and filesystem root for storage even if a Git root resolves there. Save in `.faber-output/logs/` only after checking the self-ignoring `.gitignore`, excluding symlinked or unsafe paths and using restrictive permissions. No storage root or write access yields an in-memory preview with warning and the child result.
- Count incoming bytes toward `max_capture_mb`, default min(10 MiB, total limit). Reject an explicit cap above the total. Drain after the cap, keep bounded tail and failure buffers, preserve status and label truncation. Keep bounded memory for multi-megabyte single lines.
- Assign collision-resistant names and publish complete logs atomically. Prune only recognized, oldest finished files, excluding results still being finalized and reported by active invocations. Keep the binary and stderr companion together for retention. Ignore unrelated files. Remove owned partials whose process is provably dead. An old partial with a live identity or ambiguous ownership must survive. Doctor reports aged ambiguous partials and leaves them in place. Count and size limits apply after concurrent runs settle, subject to protected current results.

### FR-05: Opt-in setup, undo and doctor
- A package install and explicit run make no host configuration changes. `faber-output init --engine claude-code --preview` shows precise planned changes without writes. Explicit apply adds or updates only an owned guidance block in the selected home’s `.claude/CLAUDE.md`. Setup neither reads nor changes other host settings, hooks or another tool's files.
- Repeat apply is idempotent. Undo removes only intact owned changes, preserves unrelated content and backups, and refuses ambiguous edits with a diagnostic. A failed update leaves the previous valid file. Provide manual guidance for Codex, Cursor and Antigravity with no managed writes for those engines.
- `faber-output doctor` checks Output config, storage and ignore safety, retention and aged partials without modifying files. Report configuration validity separately from the configured text masking state and its source (default, user or project). Warn about any ignored project disable even when masking is on. Include that a per-run opt-out can change the configured result and that binary stdout bypasses masking. Effective masking off, ignored project disables and invalid configuration are WARN findings. Return 1 if any WARN is present and 0 otherwise. With invalid configuration, report masking as unresolved. Explain where to check manual guidance. See [setup and diagnostics](../../setup.md).

## 5. Primary User / Execution Flow

```mermaid
flowchart TD
    A["Explicit run"] --> B{"Valid command and config?"}
    B -->|No| C["Diagnostic and wrapper exit status"]
    B -->|Yes| D["Spawn and capture"]
    D --> E{"Small text?"}
    E -->|Yes| F["Pass through and return child status"]
    E -->|No| G["Finalize any saved capture"]
    G --> H["Summary or preview and child status"]
    H --> I["Inspect printed log path when needed"]
```

## 6. Edge Cases & Failure Modes

| Condition | Expected System Response |
| :--- | :--- |
| Capture reaches cap | Drain to completion, keep bounded diagnostics, warn about the saved boundary. |
| Disk fails mid-run | Discard or quarantine incomplete owned data, report no full saved path and preserve child status. |
| Live or reused PID on an aged partial | Preserve file and report it for inspection. Age alone cannot prove that the writer is gone. |
| Edited or ambiguous Output guidance | Show cause and leave host configuration intact. |
| Binary or uncaught token pattern | Document residual risk and protect storage. |
| Existing project masking opt-out | Apply FR-03 on the next run, warn, and keep existing configuration and captures intact. |
| Existing mixed capture with a structured extension | Apply the new naming policy to new captures. Existing files remain readable as text and follow ordinary retention. |
| Short mixed text or small output near a threshold | Retain FR-01 pass-through, including existing byte and line limits. Wrapper policy warnings go to stderr. |

## 7. Decisions & Rejected Alternatives

| Decision | Rejected option(s) | Reason | Link |
| :--- | :--- | :--- | :--- |
| Independent namespace and manual migration, proposed | Reuse Atlas storage or silently migrate | Prevents cross-pruning, hidden writes and conflicting instructions. | private |
| Detect age without age-only deletion, proposed | Delete all partials older than one hour | Active slow or quiet commands must keep their files. | private |
| Port the reviewed preview behavior separately, proposed | Depend on merge of the Atlas preview PR | Standalone tests can verify the diagnostics without changing Atlas. | [Atlas preview PR](https://github.com/fabersep/atlas/pull/72) |
| Project settings may strengthen masking. User opt-outs and per-run overrides remain available with warnings. | Project settings can silently weaken masking, or all configured opt-outs are removed. | Shared config cannot expose text by weakening protection, and deliberate opt-outs remain visible. | private |
| Keep conservative masking for ambiguous numeric token assignments. | Exempt numeric values or counter-looking labels from redaction. | The same assignment form can carry a real credential. | private |
| Use one combined text capture for mixed structured output, with diagnostics first. | Separate structured stdout and stderr files. | One capture fits the existing storage model. Separate files would retain machine-readable stdout and require shared cap, partial failure, and paired retention rules. | private |
| No checks for Atlas's former output wrapper. | Keep detecting it in setup and doctor. | Atlas drops that feature, so there is nothing left to conflict with. | [Atlas removal](https://github.com/fabersep/atlas/pull/74) |

## 8. Open Questions & Dependencies

| ID | Question / Dependency | Impact | Status |
| :--- | :--- | :--- | :--- |
| OQ-01 | Core, preview delta, deferred items and engine/platform boundaries were approved. | First-release scope | Resolved |
| OQ-02 | The owner waived the discussion and approved this PRD and BDD. See the review record. | Implementation gate | Resolved |
| OQ-03 | The private target repository and initial branch are available. | Bootstrap | Resolved |
| OQ-04 | The owner accepted the masking authority, warning behavior and conservative counter treatment in section 7 on 2027-01-01. | Compatibility and text exposure | Resolved |
| OQ-05 | The owner accepted a single mixed `.log` and diagnostics-first preview in section 7 on 2027-01-01. | File format and recoverability | Resolved |
| OQ-06 | The owner waived scoped discussion and approved the revised PRD and BDD. See the review record. | Follow-up implementation gate | Resolved |

## 9. Review & Approval Record

| Date | Kind | Scope | Author model | Reviewer model | Outcome | Ledger |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2027-01-01 | waiver | whole spec (FR-01–05 and AC-01–25) | Codex GPT-6 | — | Owner directed proceeding directly with the approved standalone scope. | private |
| 2027-01-01 | approval | whole spec (FR-01–05 and AC-01–25) | Codex GPT-6 | — | Owner | private |
| 2027-01-01 | waiver | FR-02–05 and revised AC-07, AC-14–15, AC-26–34 | Codex GPT-6 | — | Owner explicitly chose direct approval of the revised PRD and BDD without a second-model discussion. | private |
| 2027-01-01 | approval | FR-02–05 and revised AC-07, AC-14–15, AC-26–34 | Codex GPT-6 | — | Owner | private |
| 2027-01-02 | waiver | FR-05, AC-22, AC-24, AC-25 (Atlas conflict checks removed) | Claude Opus 5.6 | — | Owner asked for the removal directly, without a second-model discussion. | private |
| 2027-01-02 | approval | FR-05, AC-22, AC-24, AC-25 (same scope) | Claude Opus 5.6 | — | Owner | private |
