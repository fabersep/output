# How FaberSEP Output works

1. Output resolves configuration from flags, the project and the selected user home. It then starts the command directly in the caller’s working directory with its environment and closed stdin.
2. It reads stdout and stderr while the process runs. Text capture combines the two streams in best-effort arrival order. Output cleans ANSI sequences and masks recognized secrets in text. Recognized binary stdout is captured separately from its redacted stderr.
3. When the command exits, a small result passes through after cleanup. A large passing check with a saved capture gets a one-line result. Other large results get a bounded preview, with likely failure lines when available. Output returns the child’s exit status, including a signal-derived status for supported interruptions.
4. On offload, Output saves data locally up to the capture limit. The reported path points to a completed file under `.faber-output/logs/` in the Git worktree root, or the caller’s directory outside Git. A storage failure preserves the child result and returns a warning alongside the in-memory preview.

A preview can omit relevant lines. Use the line numbers and exact path it prints to search the retained output. After the cap, some preview lines may be marked `[not saved]`. Redaction and cleanup can change the stored text.

Output itself makes zero network or model calls. The command you invoke runs with your ordinary environment and permissions, including any network or file access it already has. The local capture can contain sensitive data. Read the [privacy and storage details](guide.md#privacy-and-storage) before sharing a log.
