# typescript-cli-template

A GitHub template repository for command-line tools written in TypeScript. Its tooling is the tooling of `typescript-app-template`, the template for web apps: the same pinned versions, the same lint rules and the same strict TypeScript flags. Decisions are recorded in `docs/adr/`.

## Stack

- Node 26, pnpm 12, TypeScript 7 (strict), run by Node directly with no build step (ADR 0002)
- Zod 4 for validation
- Vitest for tests
- Oxlint (type-aware) and Oxfmt for lint and format, Fallow and ast-grep for analysis

All dependencies are pinned to exact versions.

## Prerequisites

- [mise](https://mise.jdx.dev/getting-started.html), activated in your shell. It is the one supported way to get Node and pnpm: `mise.toml` pins Node 26.13.1 (the `engines.node` field in `package.json`) and pnpm 12.23.0 (the `packageManager` field), and `mise install` installs both.

`scripts/doctor` checks the machine: mise and the Node and pnpm versions. It prints the fix for each failed check and exits non-zero. It is a shell script, so it runs when pnpm itself is broken.

## Quick start

```sh
mise install
pnpm install --frozen-lockfile
scripts/doctor
pnpm check      # format check, lint, glossary check, typecheck, unit tests
```

Run `pnpm check:full` before opening a pull request.

## Scripts

| Script                           | Does                                                           |
| -------------------------------- | -------------------------------------------------------------- |
| `pnpm check`                     | Format check, lint, glossary check, typecheck, unit tests      |
| `pnpm check:full`                | `check`, integration tests, then Fallow, before a pull request |
| `pnpm check:shared`              | Template only: compare the Shared files with the web Template  |
| `pnpm format`, `pnpm lint:fix`   | Rewrite files (the checks never do)                            |
| `pnpm format:check`, `pnpm lint` | Check the format and the lint rules without changing a file    |
| `pnpm lint:glossary`             | Reject names that use a term `GLOSSARY.md` says to avoid       |
| `pnpm typecheck`                 | Type-check every TypeScript file, the scripts included         |
| `pnpm test`, `pnpm test:unit`    | Unit tests (Vitest, `*.test.ts`)                               |
| `pnpm test:integration`          | Subprocess tests (`*.integration.test.ts`)                     |
| `pnpm fallow`, `pnpm ast-grep`   | Code analysis                                                  |

## Shared configuration

The Shared files are copied unchanged from `typescript-app-template`: the two config bases, `config/ast-grep/sgconfig.yml`, `scripts/doctor`, `scripts/worktree-new`, `mise.toml`, the shared coding standards and the agent workspace (`docs/agents/`, `.claude/`, `.worktreeinclude`). `AGENTS.md` lists every one. A Shared file is never edited here: change it there first, then copy it again. The root `.oxlintrc.json` and `tsconfig.json` extend the two bases and hold what only a command-line tool needs.

Not shared, and kept in step by hand: `README.md`, `AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md`, `package.json`, the lockfile, the CI workflow, `vitest.config.ts`, the ADRs, `.oxfmtrc.json`, `.gitignore`, `config/.fallowrc.json`, `config/ast-grep/rules/`, `docs/development/worktrees.md` and `docs/development/analysis.md`.

`scripts/template/shared-files.json` is the manifest: the Shared file paths and the full hash of the `typescript-app-template` commit they were copied from. `pnpm check:shared` compares the working tree with that commit and fails, naming each file, when one differs or is missing on either side. It reads the public GitHub repository by default; `pnpm check:shared --source <path>` reads a local checkout instead (the commit must be in it). It needs only Node, no installed dependencies. Everything under `scripts/template/` is Template-only: a CLI App generated from this template does not keep it.

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`: a frozen-lockfile install, then `pnpm check:full`, the same gate as local work. Its `labels` job creates the triage labels on every push to `main`.
