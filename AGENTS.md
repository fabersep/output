# FaberSEP Output

FaberSEP Output is a local TypeScript CLI. The package is `@fabersep/output`
and the executable is `faber-output`.

## Project documents

- [Master PRD](docs/master-prd.md)
- [Architecture and rules for new code](docs/architecture.md#3-rules-for-new-code)
- [Command Output PRD](docs/features/01-command-output/prd.md)
- [Command Output acceptance criteria](docs/features/01-command-output/acceptance_criteria.md)

Read the relevant contracts, approval record, and any records in
`docs/decisions/` and `docs/lessons/` before changing behavior. Run
`faber-standards` before non-trivial code changes. A change to behavior needs a
completed discussion or owner waiver followed by owner approval in the feature
PRD, and an updated PRD and acceptance criteria. Keep document IDs stable. Mark
behavior verified when the owner has approved it and implementation evidence
covers the contract.

## Development checks

- Run `npm ci`, `npm run build`, `npm test`, and `npm pack --dry-run`.
- CI covers Node.js 22 and 24 on Linux and macOS.
- Use throwaway `HOME` and `FABER_USER_HOME` for tests that touch host setup.
- Use Conventional Commits. Keep release automation out of bootstrap changes.
- Keep product state independent of Atlas and preserve upstream license and
  attribution notices when porting files.
