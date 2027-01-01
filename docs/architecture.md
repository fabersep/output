---
id: project.architecture
type: architecture
status: in_review
last_updated: 2027-01-01
---

# FaberSEP Output — Architecture Guide

Design rows describe the proposed architecture for the approved feature scope. Module paths reflect the implemented runner, setup and diagnostics. See the [feature contract](features/01-command-output/prd.md).

## 1. System Context & Purpose

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-01"></a>`ARC-01` | System purpose & context (CLI) | Proposed | Local CLI for developers and coding agents | cli, child process, project | No network or model invocation by Output |

## 2. Architecture Style & Layering

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-02"></a>`ARC-02` | Architecture style (CLI) | Proposed | Single npm CLI with independent local state | src/ | Keep the runner usable without setup |
| <a id="arc-03"></a>`ARC-03` | Layers & dependency direction (CLI) | Proposed | CLI dispatches to runner or setup/doctor; capture and storage have narrow responsibilities | src/ | No host integration dependency in the runner |
| <a id="arc-04"></a>`ARC-04` | Repository structure & workspace (CLI) | Proposed | Single package, docs, fixtures and tests | package.json, docs/, test/ | Keep repository and package independent of Atlas |
| <a id="arc-05"></a>`ARC-05` | Languages, runtimes & frameworks (CLI) | Proposed | Strict TypeScript and Node.js ESM; Node 22/24 on Linux and macOS, exercised in CI | package.json, tsconfig.json | Use supported Node standard modules |

## 3. Rules for New Code

- Scoped default (proposed), [ARC-01](#arc-01) (CLI). Keep Output local and independent.
- Scoped default (proposed), [ARC-03](#arc-03) (CLI). Keep optional host guidance outside the runner.
- Scoped default (proposed), [ARC-07](#arc-07) (CLI). Execute direct argv with no shell.
- Scoped default (proposed), [ARC-16](#arc-16) (CLI). Pass disposable homes explicitly in tests and diagnostics.
- Scoped default (proposed), [ARC-20](#arc-20) (CLI). Reject invalid configuration before spawning.
- Scoped default (proposed), [ARC-21](#arc-21) (CLI). Preserve the child outcome after spawn.
- Scoped default (proposed), [ARC-27](#arc-27) (CLI). Report saved paths only after finalization.
- Scoped default (proposed), [ARC-28](#arc-28) (CLI). Protect current and active captures.
- Scoped default (proposed), [ARC-33](#arc-33) (CLI). Redact before any text persistence.
- Scoped default (proposed), [ARC-40](#arc-40) (CLI). Modify only owned setup artifacts.
- Scoped default (proposed), [ARC-53](#arc-53) (CLI). Make doctor read-only.
- Scoped default (proposed), [ARC-63](#arc-63) (CLI). Verify each claimed platform from the packed package.

## 4. Runtime Components & Deployment

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-06"></a>`ARC-06` | Runtime components (CLI) | Proposed | CLI, direct child, setup planner, doctor | Runtime Components | Keep work in invocation scope |
| <a id="arc-07"></a>`ARC-07` | Process model & startup (CLI) | Proposed | One wrapper per run with explicit child lifecycle | src/output/run.ts | No shell evaluation; inherit cwd and environment; close stdin |
| <a id="arc-09"></a>`ARC-09` | Environments (CLI) | Proposed | Development, CI, clean package smoke and exact release commit | test/, .github/workflows/ | Use disposable project directories and homes |
| <a id="arc-11"></a>`ARC-11` | CI/CD & release (CLI) | Proposed | CI first; first publication and later automation gated separately | package.json, .github/workflows/ | Release workflow remains absent from bootstrap |

### Runtime Components

| Component | Kind | Entry Point | How It Starts | Storage | Stack |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Output | Local CLI | faber-output | Developer or agent invokes binary | .faber-output | Node / TypeScript |
| Child | External process | User argv | Direct spawn | Child-defined | User tool |
| Setup and doctor | Command paths | init / doctor | Explicit invocation | Owned guidance for apply only | Node filesystem API |

## 5. Code Organization & Conventions

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-12"></a>`ARC-12` | Module boundaries (CLI) | Proposed | Runner, storage and setup boundaries | Module Boundaries | Keep optional adapter code outside the execution path |
| <a id="arc-13"></a>`ARC-13` | Code placement & change recipes (CLI) | Proposed | Port focused source and tests by contract | src/, test/ | Register changed behavior in PRD and BDD |
| <a id="arc-14"></a>`ARC-14` | Naming conventions (CLI) | Proposed | Product-specific CLI, paths and managed markers | package.json, src/ | Use CLI names in the PRD consistently |
| <a id="arc-15"></a>`ARC-15` | Coding rules & enforcement (CLI) | Proposed | Apply project standards and compile strict TypeScript | AGENTS.md, tsconfig.json | Follow the spec gate before non-trivial code |
| <a id="arc-16"></a>`ARC-16` | Dependency injection & composition (CLI) | Proposed | Pass process, filesystem paths and home context explicitly where needed | src/output/run.ts, src/setup/ | Do not let test or doctor calls fall back to the real home |
| <a id="arc-17"></a>`ARC-17` | Shared helpers & utilities (CLI) | Proposed | Reuse bounded capture helpers and existing derivation patterns after provenance review | src/output/capture.ts | Avoid generic framework or wholesale extraction |
| <a id="arc-18"></a>`ARC-18` | Generated code (CLI) | Proposed | Compile TypeScript to dist for npm packaging | dist/ | Rebuild in CI; no generated runtime artifacts in source control |
| <a id="arc-67"></a>`ARC-67` | Dependency & supply-chain policy (CLI) | Proposed | Prefer Node built-ins and check the release file allowlist | package-lock.json | Review third-party notices and reject unused Atlas dependencies |

### Module Boundaries

| Module / Directory | Responsibility | Allowed Dependencies | Notes |
| :--- | :--- | :--- | :--- |
| src/bin.ts | CLI dispatch | Command modules | Thin entry point |
| src/output/run.ts, src/output/capture.ts | Child lifecycle, redaction, capture and card | Config, storage, Node APIs | Bounded streaming |
| src/output/logs.ts | Root, paths, finalization, retention | Node filesystem and path APIs | No host settings |
| src/setup/, src/setup/doctor.ts | Plan or apply guidance; diagnose | Config, read-only storage checks, Node APIs | Separate ownership |

## 6. Request & Execution Pipeline

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-19"></a>`ARC-19` | Request lifecycle (CLI) | Proposed | Parse before spawn, drain streams, finalize, print, return status | src/output/run.ts | Observe the child completion even when storage fails |
| <a id="arc-20"></a>`ARC-20` | Input validation (CLI) | Proposed | Validate merged settings before mutation | src/output/config.ts | Fail fast on invalid options and named limits |
| <a id="arc-21"></a>`ARC-21` | Error handling (CLI) | Proposed | Keep invalid-input errors distinct from post-spawn storage warnings | src/output/run.ts | Preserve child status after spawn |
| <a id="arc-22"></a>`ARC-22` | API style & serialization (CLI) | Proposed | Human-readable CLI, stable exit and log discovery contracts | docs/guide.md | No public library or MCP contract in v1 |

### Core Data & Execution Flows

- Validate CLI and merged config, resolve storage eligibility, spawn, and drain. Early sanitized bytes stay in a bounded buffer until output qualifies for offload. Use bounded redaction state, a stdout type sample, and head, tail and error buffers. An active marker protects the finalized files until the report reaches stdout. Stream permitted bytes to private partial files, finalize, prune owned captures, and render one result. Signal handling uses the same finalization path.
- Setup plans an owned host edit against the current file and reports it on preview. Apply takes an exclusive local lock, rechecks host conflicts and the target file, and atomically replaces the guidance file. Undo checks the body and ownership metadata before removing its block. Doctor uses the same read-only storage checks and reports aged ambiguous partials without deleting them.

## 7. Data & State

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-24"></a>`ARC-24` | Persistence (CLI) | Proposed | Root-local storage separate from host guidance | src/output/logs.ts | Keep all retained command data in the project namespace |
| <a id="arc-25"></a>`ARC-25` | Data access pattern (CLI) | Proposed | Direct reads by reported path; retention walks owned names only | src/output/logs.ts | Never follow symlinks or prune unrelated files |
| <a id="arc-26"></a>`ARC-26` | Schema & migrations (CLI) | Proposed | Own config keys with manual copy guidance from Atlas | docs/guide.md | Do not read Atlas settings as defaults |
| <a id="arc-27"></a>`ARC-27` | Transactions & consistency (CLI) | Proposed | Exclusive partial creation and same-directory atomic rename | src/output/logs.ts | Publish paths only after successful finalization |
| <a id="arc-28"></a>`ARC-28` | Concurrency & locking (CLI) | Proposed | Concurrent runs have unique paths and preserve active files | src/output/logs.ts | Use writer identity when checking partials and tolerate already-removed files |
| <a id="arc-30"></a>`ARC-30` | File & blob storage (CLI) | Proposed | Private directories and restricted files; binary companion stays paired | src/output/logs.ts | Validate ignore structure and reject unsafe destinations |
| <a id="arc-31"></a>`ARC-31` | Client-side state & offline (CLI) | Proposed | CLI works offline with local config and files | src/ | No background component |
| <a id="arc-32"></a>`ARC-32` | Search (CLI) | Proposed | Targeted search with ordinary host tools | docs/guide.md | Show exact saved paths and usable line numbers |
| <a id="arc-33"></a>`ARC-33` | Data lifecycle & privacy (CLI) | Proposed | Redact before sink; bounded retention after runs | src/output/capture.ts, src/output/logs.ts | Record clear cap and redaction limits |

## 8. Integrations & Async Work

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-37"></a>`ARC-37` | Events (CLI) | Proposed | Node process and stream events are internal | src/output/run.ts | Handle error, close and interruption without double finalization |
| <a id="arc-40"></a>`ARC-40` | Idempotency (CLI) | Proposed | Repeatable setup; owned edits only | src/setup/ | Apply and undo preserve unrelated content and conflict on ambiguity |

## 9. Public Interfaces, Contracts & Versioning

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-43"></a>`ARC-43` | Public interfaces (CLI) | Proposed | run, init, doctor, help and version | src/bin.ts | Expose no command execution via MCP |
| <a id="arc-44"></a>`ARC-44` | Contract source & documentation (CLI) | Proposed | Feature PRD, BDD and user guide | docs/ | Keep command help aligned with the contract |
| <a id="arc-45"></a>`ARC-45` | Versioning & compatibility (CLI) | Proposed | Pre-1.0 package and independent Atlas namespaces | package.json, docs/guide.md | Review format breaking changes explicitly |

### Public Interfaces

| Interface | Contract |
| :--- | :--- |
| faber-output run | Explicit argv, child status, printable result or saved paths |
| faber-output init | Engine-specific preview, explicit setup and ownership-aware undo |
| faber-output doctor | Read-only actionable diagnostics |
| faber-output --help / --version | CLI usage and package version, available from an empty directory |
| Project config | .faber-output.json at effective root |
| User config | $FABER_USER_HOME/.faber/output/config.json, falling back to the user home |

## 10. Operational Concerns

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-46"></a>`ARC-46` | Configuration (CLI) | Proposed | CLI, project, Output-only global, defaults | src/output/config.ts | Support an injected test home |
| <a id="arc-47"></a>`ARC-47` | Secrets management (CLI) | Proposed | Recognized text patterns redacted before output and storage | src/output/capture.ts | Report binary and opt-out limitations |
| <a id="arc-48"></a>`ARC-48` | Feature flags (CLI) | Proposed | Explicit engine, preview and undo flags only for setup | src/setup/ | No automatic install or rewrite |
| <a id="arc-49"></a>`ARC-49` | Logging (CLI) | Proposed | Local command captures; concise diagnostics | src/output/logs.ts, src/output/run.ts | No metrics events or raw command labels |
| <a id="arc-52"></a>`ARC-52` | Error reporting (CLI) | Proposed | Actionable stderr, preview or doctor messages | src/output/run.ts, src/setup/doctor.ts | Keep secrets out and expose persistence failure |
| <a id="arc-53"></a>`ARC-53` | Health checks (CLI) | Proposed | Read-only structural diagnostics | src/setup/doctor.ts | Never repair files on a diagnostic run |
| <a id="arc-55"></a>`ARC-55` | Authorization (CLI) | Proposed | Child runs as invoking user and retains client permissions | src/output/run.ts, src/setup/ | No permission approvals or escalation |
| <a id="arc-59"></a>`ARC-59` | Date, time & time zones (CLI) | Proposed | UTC names; monotonic elapsed time where available | src/output/logs.ts, src/output/run.ts | Stabilize timestamps in test fixtures only |
| <a id="arc-68"></a>`ARC-68` | Cryptography & data protection (CLI) | Proposed | OS permissions and redaction for local data | src/output/logs.ts, src/output/capture.ts | No at-rest encryption feature; residual sensitive data remains possible |

## 11. Quality, Testing & Build

| ID | Concern | Status | Approach | Where | Rule for New Code |
| :--- | :--- | :--- | :--- | :--- | :--- |
| <a id="arc-62"></a>`ARC-62` | Testing strategy (CLI) | Proposed | Port source fixtures and assert standalone BDD | test/ | Separate detailed stream unit cases from CLI and package fixtures |
| <a id="arc-63"></a>`ARC-63` | Quality gates (CLI) | Proposed | CI package checks and evidence for supported platforms | test/, .github/workflows/ | No release claim before exact artifact and install checks |
| <a id="arc-64"></a>`ARC-64` | Performance & scalability (CLI) | Proposed | Bounded streaming, retention and previews | src/output/capture.ts, src/output/logs.ts | Assert working-set growth and large-line handling |
| <a id="arc-65"></a>`ARC-65` | Availability & recovery (CLI) | Proposed | Preserve child status and surface write or finalization failures | src/output/run.ts | No success path for a nonexistent saved file |
| <a id="arc-66"></a>`ARC-66` | Build, run & test commands (CLI) | Proposed | npm ci, npm run build, npm test, npm pack --dry-run | package.json | Smoke-test the packed tarball in a clean home |

### Build, Run & Test

| Component | Routine | Command | Directory | Defining File | Tool |
| :--- | :--- | :--- | :--- | :--- | :--- |
| CLI | Install / build / test / pack | npm ci, npm run build, npm test, npm pack --dry-run | repository root | package.json | npm, TypeScript, Node test runner |
| Artifact | Install and run | `npm install -g --prefix <temp-prefix> <tarball>`, then `faber-output --help` and `faber-output --version` | disposable project/home | packed package | npm, Node |

## 12. Invariants, Decisions & Technical Debt

### Architectural Invariants

- The execution path has no Atlas, setup or network dependency.
- An incomplete or unsafe capture is never advertised as the saved file.
- Active captures outlive concurrent pruning and an aged live PID is insufficient evidence for cleanup.

### Anti-Patterns

- Executing a rewritten shell command from setup guidance.
- Crossing into Atlas directories during retention, setup, undo or doctor.
- Claiming an absolute Node RSS ceiling across runtimes without measured evidence.

### Technical Debt & Open Architectural Questions

- GAP-01. CI exercises the packaged CLI on Linux/macOS under Node 22/24. The exact publication artifact still needs verification.
- GAP-02. Disposable-home fixture and package tests cover host files and CLI behavior. Check guidance loading in a live Claude Code session before making a host compatibility claim.
- GAP-03. A PID alone cannot distinguish a reused identity from an active writer. Doctor reports an ambiguous aged file and leaves it intact until ownership can be resolved.


## Not Applicable Concerns

| ID | Concern | Components | Reason |
| :--- | :--- | :--- | :--- |
| ARC-08 | Deployment & hosting | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-10 | CDN & static delivery | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-61 | UI system & accessibility | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-23 | Real-time communication | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-29 | Caching | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-34 | External services | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-35 | Resilience of outbound calls | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-36 | Messaging & queues | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-38 | Scheduling | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-39 | Webhooks | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-41 | Notifications | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-42 | Payments | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-50 | Monitoring & metrics | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-51 | Tracing | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-54 | Authentication & identity | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-56 | Web & transport security | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-57 | Multi-tenancy | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-58 | Internationalization & localization | All | Local, single-invocation CLI with no hosted service or background runtime. |
| ARC-60 | Audit trail | All | Local, single-invocation CLI with no hosted service or background runtime. |

## Review & Approval Record

| Date | Kind | Scope | Author model | Reviewer model | Outcome | Ledger |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
