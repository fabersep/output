# How FaberSEP Output works

Output processes command output locally. The command you launch and the agent host each have their own access to files and services.

![Flow from a child command through local cleanup, short pass-through or capped storage, to a terminal or agent host. The host can read a saved file and may send visible text to its model provider.](assets/capture-diagram.svg)

## Run and clean

`faber-output run -- <command> [args...]` starts one child directly with the current working directory, inherited environment, and closed stdin. The child has the same file access and can make its own network requests. The wrapper makes no network or model calls.

For text, Output combines stdout and stderr in best-effort arrival order, cleans ANSI sequences, and masks recognized secrets before display or storage. Text masking starts on. A project can enable it, and an attempted project opt-out is ignored with a warning. A user setting can disable it when the project does not enable it. `--no-redact` overrides the configured policy for one run. `faber-output doctor` shows the configured state and source.

Recognized binary stdout is kept verbatim up to the cap, with a metadata-only preview. Its stderr is handled as text and can have a separate companion file. Pattern masking can miss secrets and can also remove ordinary counters with sensitive-looking labels.

## Return and retain

| Result | What Output returns |
| --- | --- |
| Short ordinary text | Cleaned text and the child status. Default limits are 40 lines and 4,096 bytes. Auto mode allows a larger byte budget for certain direct readers. |
| Large passing check with a finalized, uncapped text capture | A one-line PASS and a saved path when the result is eligible. |
| Other offloads, failures, or interrupted captures | A bounded preview and the child outcome. Likely failure lines appear when recognized. |
| Offloaded JSON or NDJSON with child stderr | A combined `.log` and a diagnostics-first preview. Stream interleaving can make the original structured stdout unrecoverable. |
| Storage unavailable | A warning and the available in-memory preview. The child status is preserved. |

An offload writes to a private partial and reports a path after successful finalization. The location is `.faber-output/logs/` at the Git worktree root, or at the working directory outside Git when eligible. The default capture cap is 10 MiB of incoming data per invocation, shared across streams. Output keeps draining after the cap. Lines marked `[not saved]` may be incomplete, interleaved, or preview-only. A file line number refers to a complete line at its actual saved position.

Retention targets 20 finished files and 20 MiB of finished captures at defaults. Output protects active writers and their current results. Older captures can disappear as later runs finish.

## Read and share

Copy the exact saved path into a quoted shell argument for a targeted `grep` or `sed` read. Terminal output, saved files and any extracts can contain sensitive data. A host can read the file and may send visible text to its provider. User actions such as backups, artifact uploads, and manual sharing can also copy the file. Review excerpts before sharing.

Use the producer directly with separately redirected stdout and stderr for a machine-readable export. See the [configuration and storage guide](guide.md#privacy-and-storage) and the [FAQ](faq.md).
