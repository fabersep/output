---
id: project.master_prd
type: master_prd
status: in_review
last_updated: 2027-01-01
---

# FaberSEP Output — Master Product Requirements Document (PRD)

## 1. Executive Summary & Vision

### 1.1 What is FaberSEP Output?

FaberSEP Output is a local command-line wrapper for developers and coding agents. Run a test, build, or query once. Short output goes straight through. Long output is saved locally with a compact result, the original exit status, and an exact path for targeted reads.

### 1.2 Core Value Proposition

- Developers get a compact result with enough information to find errors and inspect the captured output.
- Coding agents can inspect the output of the original command without running it again.
- Teams can share output limits in project configuration. Optional setup is inspectable and reversible.

## 2. Problem Statement & Value Pillars

### 2.1 The Core Problem

A successful test run can print hundreds of lines, while the useful error from a failed run may sit far from its tail. An agent can lose important evidence by trimming output at the shell boundary, or use excessive context by reading everything at once.

### 2.2 Core Value Pillars

1. Preserve the command result and retain the captured evidence.
2. Keep routine output small and surface useful failure lines.
3. Keep storage, redaction, and retention local and visible.
4. Let users choose when to wrap a command and whether to install guidance.

## 3. Target Audience & Ecosystem

Developers, coding agents, and teams that use non-interactive command-line tools. The CLI works without an agent integration. Proposed dedicated guidance covers Claude Code via explicit setup and Codex, Cursor, and Antigravity via manual instructions. Compatible host versions must be verified before they are named in launch docs.

## 4. Core User Journeys

### Journey 1: Setup & First Value (Onboarding)

Install `@fabersep/output` and run `faber-output run -- npm test` from a project. For large passing checks, read the PASS line and follow the printed log path if needed. Setup can be previewed and applied separately.

### Journey 2: Primary Daily Workflow (Core Loop)

Run a test, build, or query using explicit argument boundaries. Read the pass-through output, summary, or preview. Use normal line-based or binary tools on the reported path when more detail is needed.

### Journey 3: Edge Cases, Failure Modes & Recovery

Inspect the failure preview and the indicated log lines. A storage or capture failure produces an explicit warning and preserves the child's result. Run read-only diagnostics to inspect configuration and coexistence issues. Undo only owned guidance and retain logs; remove the package separately.

## 5. Capability Overview

| Capability | Lifecycle Status | Canonical Spec | Summary |
| :--- | :--- | :--- | :--- |
| Explicit command execution and capture | Implemented | [Command Output PRD](features/01-command-output/prd.md) | Direct execution, bounded capture, exact child result |
| Preview and local storage | Implemented | [Command Output PRD](features/01-command-output/prd.md) | Redaction, retained files, discovery, retention, failure details |
| Optional guidance and diagnostics | Implemented | [Command Output PRD](features/01-command-output/prd.md) | Preview, explicit apply, undo, manual integration, coexistence |

### Checked Concerns

| Concern | Mark | Evidence or Reason |
| :--- | :--- | :--- |
| Product and platform verification | GAP-01 | Standalone CLI behavior is covered by local and CI fixtures. Release artifact and live client checks are tracked separately. |
| Hosted services and accounts | N/A | The product runs locally. |

## 6. Constraints & Operating Boundaries

The approved identity is FaberSEP Output, repository `fabersep/output`, npm package `@fabersep/output`, executable `faber-output`. The draft targets Node.js 22 and 24 on Linux and macOS. Published support depends on packaged end-to-end tests. Output itself has zero network calls, telemetry or model calls. A user-selected child runs with the user's ordinary permissions and may perform its own I/O. The wrapper is for direct non-interactive commands. Logs can contain sensitive data, particularly binary output or when text redaction is disabled.

## 7. Explicit Non-Goals (Scope Containment)

- Atlas code maps, MCP, and Atlas command or on-disk compatibility aliases.
- Automatic rewrites, chain or pipeline instrumentation, agent subagents, quiet-test skills, and metrics in the proposed first release.
- Comparative superiority and total-cost claims (owner).
- Atlas merge or release as a prerequisite (owner).

## 8. Success Metrics & Quality Signals

All required BDD scenarios have named standalone evidence. A clean package install can run a test once, preserve results, expose the stored output, preview optional setup, undo owned changes, and uninstall. A long successful check is one line. Failure preview budgets, storage bounds, and child exit codes are asserted on synthetic fixtures. Report only checked behavior at launch until separate publishable measurements exist.

## 9. Context Gaps, Assumptions & Open Questions

- The owner approved the first-release feature scope. Platform support and architecture remain subject to implementation evidence.
- The target repository exists. The feature PRD records the discussion waiver and approval.
- Local and CI tests cover Linux/macOS and Node 22/24 package smoke checks. Live host sessions and the publication artifact remain to be verified. See the [feature BDD](features/01-command-output/acceptance_criteria.md).

## Review & Approval Record

| Date | Kind | Scope | Author model | Reviewer model | Outcome | Ledger |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
