# typescript-cli-template

A command-line tool written in TypeScript (see `GLOSSARY.md` for terms such as CLI App, Command, Example feature). One CLI App at the root, its code in `src/`. Decisions live in `docs/adr/`.

<!-- template-only:start -->

This repository is the CLI Template: the public starting point CLI Apps are generated from. The terms CLI Template and web Template are in `GLOSSARY.md`.

<!-- template-only:end -->

## Stack

Node 26 and pnpm 12 (pinned by `mise.toml`, matching `engines.node` and `packageManager` in `package.json`), TypeScript 7 (strict), Crust for Commands (ADR 0001), Zod 4, Vitest, Oxlint (type-aware), Oxfmt, Fallow, ast-grep. Node runs the TypeScript source directly: there is no build step and no build tool (ADR 0002). Every dependency is pinned to an exact version. Never add ESLint, Prettier or Biome.

<!-- template-only:start -->

In the CLI Template a pinned version is the same version the web Template pins when both use it, and ESLint, Prettier and Biome are ruled out by web Template ADR 0002.

<!-- template-only:end -->

## Working rules

- Read existing code before adding a pattern; follow the one already there.
- Prefer the simplest working solution. No speculative abstractions.
- Verify behaviour with evidence (a test, a command's output, the running Command) before claiming work is done.
- For complex tasks use separate implement, review and verify agents rather than one agent marking its own work.
- Follow `docs/development/coding-standards.md` and `docs/development/coding-standards-repo.md`.

## Scripts

- Setup: install [mise](https://mise.jdx.dev/getting-started.html) and run `mise install`; it is the only supported way to get Node and pnpm. `scripts/doctor` checks the machine (mise, Node, pnpm) and prints the fix for each failure. Run it first when node or pnpm misbehaves. It is a shell script because pnpm may be the broken tool.
- `pnpm check` while working: format check, lint, glossary check, type check and unit tests. `pnpm check:full` before opening a PR: `check`, then the integration tests and Fallow. CI runs `pnpm check:full` itself, so a step added to the script runs everywhere.
- `pnpm install:bin` and `pnpm uninstall:bin` link and unlink the command under `~/.local/bin` (`--dir <directory>` to change; tests always pass a temporary one). They read the command name from `bin` in `package.json` and never touch a file they did not create (ADR 0002).
- Mutating scripts are named apart from checks: `format`, `lint:fix`. A check never rewrites a file.
- Run tools through their scripts, which carry the config paths (`config/`).
- The type check, Oxlint and Oxfmt cover every TypeScript file, the scripts included, not only `src/`.
- Run Fallow after adding, moving or deleting files or exports, and fix its findings instead of ignoring them. Use ast-grep for structural search and codebase-wide rewrites instead of regex; `pnpm lint:glossary` rejects names that use a GLOSSARY.md _Avoid_ term. See `docs/development/analysis.md`.
- Unit tests are `*.test.ts`; integration tests are `*.integration.test.ts`.

## Code organisation

- The root holds only files a tool requires there. A new tool config goes in `config/` when its CLI accepts a path; editor-discovered configs (`.oxlintrc.json`, `.oxfmtrc.json`, `vitest.config.ts`) stay at the root.
- The root `.oxlintrc.json` and `tsconfig.json` extend `config/oxlint.base.json` and `config/tsconfig.base.json`. Neither tool inherits everything: the root `.oxlintrc.json` states `env` and `ignorePatterns` in full, and the root `tsconfig.json` states `lib`, `types`, `include` and `exclude` in full, sets `module` and `moduleResolution` to `nodenext` and turns on `erasableSyntaxOnly` and `verbatimModuleSyntax` because Node runs the source (ADR 0002).
- `src/` holds the App code, `config/` holds tool config (`.fallowrc.json`, `ast-grep/`), and `scripts/` holds the shell and TypeScript scripts.
- One folder per Command or feature, with its Zod input schema beside it. Add a Command by copying the folder of one already there.
- A Command is defined with Crust, the one way to define a Command (ADR 0001). It returns a discriminated-union result; one place at the entry point turns results into output and an exit code.
- `src/lib/` holds shared helpers. Environment variables are parsed with Zod in `src/lib/env.ts`, the only module that reads `process.env` (a unit test fails on another), so every variable the App reads is listed in one place.
- A directory exists only when something lives in it.

## Command conventions

- Results go to stdout and diagnostics to stderr. A Command returns a `CommandResult` (`src/lib/command-result.ts`): `{ ok: true, output, diagnostic? }` writes `output` to stdout and the optional `diagnostic` (a warning, a note on how the result was made) to stderr; `{ ok: false, message }` writes `message` to stderr alone. `src/cli.ts` is the one place that turns a result into output and an exit code.
- Exit code 0 is success, 1 is an expected failure, 2 is a usage error (unknown Command, missing argument, invalid flag). A Command group run with no subcommand prints help and exits 0.
- A usage error prints one line (`Error: ...`), a blank line and the help of the Command it was meant for, all on stderr (`src/lib/usage-errors.ts`).
- An expected failure is returned as a result and printed without a stack trace. Only bugs throw.
- Colour is off when the stream a text is written to is not a terminal, or `NO_COLOR` is set: the usage on a usage error goes to stderr and follows stderr (`src/lib/usage-errors.ts`). Crust's help follows it too; bold and dim text remain in a terminal under `NO_COLOR`, which is not a colour.

## Removing the Example feature

The Example feature is `src/features/slug/` (the `slug` group with its `make` and `check` Commands, the Slug function and their tests). To start a CLI App clean, after reading it:

1. Delete `src/features/slug/`. Its integration tests (the usage-error and group cases) go with it.
2. In `src/cli.ts`, delete the `slugCommand` import and the `.add(slugCommand)` call. Add your own Commands there the same way: copy a feature folder, import its group or Command and `.add(...)` it.
3. Replace the Slug entry in `GLOSSARY.md` with your own domain object. No check fails if you forget, but the entry is stale.
4. Run `pnpm format` (removing the `.add(...)` call leaves `src/cli.ts` formatted differently), then `pnpm check:full`. It passes with no Command: `src/cli.integration.test.ts` names none, and `src/lib/` (the result type, the usage-error report, the environment module, `run-cli.ts`) is the base your Commands use.

<!-- template-only:start -->

## Setup and the Template-name guard

A CLI App is generated from the CLI Template with "Use this template", then `pnpm init:project <name>` (`scripts/init-project.ts`, logic in `scripts/setup.ts`; with no name it asks, given a terminal or `--interactive`). It runs before `pnpm install`: Node only, no dependencies. It replaces the Template's name in `package.json` (the package name and the `bin` command), the `README.md` title and the `AGENTS.md` title, and prints every line it changed or removed (with its path and line number), every file it deleted and every script it dropped; deletes `scripts/template/`, `scripts/fresh-copy.setup.test.ts`, the setup command's own tests (`scripts/setup.test.ts` and `scripts/init-project.integration.test.ts`) and `.github/workflows/drift.yml`, removes the `check:shared`, `sync:shared`, `check:drift` and `test:setup` scripts, removes the text between a pair of start and end marker comments (the word `template-only`, a colon, then `start` or `end`, in the comment syntax of the file) from the files `MARKED_FILES` lists in `scripts/setup.ts`, and writes `config/setup.json`, the setup record. The same name again changes nothing; a different name is an error. Everything that setup removes is listed in `scripts/setup.ts`; add new Template-only text between markers, never outside them.

`pnpm test:setup` (`scripts/fresh-copy.setup.test.ts`, the `setup` Vitest project) exports `HEAD` to a fresh folder, sets it up, installs and runs that App's `pnpm check:full` and its renamed command. It is slow, tests `HEAD` (commit first), and is not part of `check` or `check:full`. CI runs it in the Template-only `setup` job.

The Template-name guard is `scripts/check-template-name.ts`: it fails, naming each file and line, while a tracked file still names the Template, except `scripts/setup.ts` (`KEEPS_TEMPLATE_NAME`) and the `github.repository` conditions in `.github/workflows/ci.yml` (`KEEPS_TEMPLATE_LINES`). CI runs it in every repository but the CLI Template.
<!-- template-only:end -->

<!-- template-only:start -->

## Shared files

The paths below are copied unchanged from the web Template (`typescript-app-template`). Never edit one here: change it in the web Template first, then copy it again. Where this repository needs something a Shared file lacks, it adds a file of its own beside it.

| Shared file                                                     | This repository's own part                                        |
| --------------------------------------------------------------- | ----------------------------------------------------------------- |
| `config/oxlint.base.json`                                       | `.oxlintrc.json`                                                  |
| `config/tsconfig.base.json`                                     | `tsconfig.json`                                                   |
| `scripts/doctor`                                                | `scripts/doctor-repo` (sourced when present; not needed so far)   |
| `scripts/worktree-new`                                          | `scripts/worktree-new-repo` (run when present; not needed so far) |
| `docs/development/coding-standards.md`                          | `docs/development/coding-standards-repo.md`                       |
| `docs/agents/` (every file)                                     | `AGENTS.md`                                                       |
| `.claude/agents/`, `.claude/hooks/`, `.claude/settings.json`    | none                                                              |
| `mise.toml`, `.worktreeinclude`, `config/ast-grep/sgconfig.yml` | none                                                              |

The manifest is `scripts/template/shared-files.json`: exactly the paths above and the web Template commit the copies came from. `pnpm check:shared` compares the working tree with that commit and fails, naming each file, on any difference or any file missing on either side; `--source <path>` reads a local web Template checkout instead of GitHub. It is Template-only machinery: everything under `scripts/template/` (manifest, commands, their tests and the git fixture helper) is removed together by the setup command, and uses only Node, no installed dependencies. The check is not part of `check:full`, because it reaches GitHub; CI runs it in the Template-only `shared` job instead.

`pnpm check:drift` (`scripts/template/check-drift.ts`, run daily by `.github/workflows/drift.yml`, which opens or updates one issue) compares the Shared files and the exact versions of every dependency in both `package.json` files, plus the Node and pnpm pins, with the web Template's `main`; a dependency only one template lists is not drift. It exits 0 for no drift, 1 for drift, 2 for a usage error and 3 when the comparison could not be made (a file or the web Template cannot be read); the workflow opens or updates the issue on 1 only and otherwise just fails the run. It is Template-only too, and not part of `check:full`.

To take a web Template change: merge it there, run `pnpm sync:shared --commit <full hash>` (`--source <path>` for a local checkout; with no `--commit` it copies uncommitted files and records the checkout's `HEAD`, so check it with `pnpm check:shared --source <path> --working-tree` and never commit that manifest), then `pnpm check:shared`. `sync:shared` rewrites files, so it is named apart from the checks and `check` never runs it. A manifest path missing in the source is an error that names it and changes nothing.

Not shared, and kept in step with the web Template by hand: `.oxfmtrc.json`, `.gitignore` (the block above the web Template's "Web app only" marker), `config/.fallowrc.json`, `config/ast-grep/rules/` (the glossary rule holds this repository's own avoided terms), `docs/development/worktrees.md` and `docs/development/analysis.md`.
<!-- template-only:end -->

## Testing

- Test behaviour through public seams. The main seam is the process boundary: an integration test starts the real Command as a subprocess in a temporary directory and asserts on stdout, stderr, the exit code and the files it leaves. Pure functions get plain Vitest unit tests.
- No mocks. Nothing inside the process is mocked or injected.
- A test states what a user of the Command observes. It does not assert on which internal function ran or on the framework's parsed-argument objects, so it survives a change of framework.
- Write the test first and watch it fail.
- The hooks under `.claude/hooks/` keep their own tests; the unit tests run them.

## Agent skills

### Issue tracker

Issues are tracked in this repo's GitHub Issues (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## Worktrees

Feature work happens in a git worktree, one issue per worktree, so the Integration checkout stays on a clean `main`. This is mandatory.

- **Create**: `scripts/worktree-new <issue> <slug>` makes `.claude/worktrees/<issue>-<slug>` on branch `<issue>-<slug>` from `origin/main`, copies the gitignored files listed in `.worktreeinclude`, installs dependencies and runs `scripts/doctor`. The full create-to-remove workflow is in `docs/development/worktrees.md`. Worktree subagents (`isolation: "worktree"`) get a folder Claude Code picks; see `docs/agents/delegation.md`.
- **Finish**: push the branch and open a PR whose body says `Closes #<issue>`. There are no release labels.
- **Clean up** after merge: `git worktree remove .claude/worktrees/<name>`, then delete the branch.
- **Implementing** one issue with `/implement`: first run `scripts/worktree-new <issue> <slug>` and work inside that worktree, even though the skill says to commit to the current branch. Then follow the steps in `docs/agents/delegation.md` ("A single issue").
- **Orchestrating** a spec's tickets in parallel: run `/implement-spec`, with the repo specifics in `docs/agents/delegation.md`.

## Role agents

Subagents use the role agents in `.claude/agents/` (explorer, implementer, merger, reviewer), which set their models; a `PreToolUse` hook enforces this. See `docs/agents/delegation.md`.

## More detail

- `docs/development/coding-standards.md` and `coding-standards-repo.md`: the coding standards `/code-review` checks against; the second holds the ones only this repository needs.
- `docs/development/worktrees.md`: the worktree workflow, from create to clean up.
- `docs/development/analysis.md`: Fallow, ast-grep and the glossary rule.
- `docs/adr/`: architecture decisions.
