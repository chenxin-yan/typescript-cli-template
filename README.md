# typescript-cli-template

A command-line tool written in TypeScript, with pinned versions, strict lint rules and strict TypeScript flags. Decisions are recorded in `docs/adr/`.

<!-- template-only:start -->

This repository is a GitHub template repository for command-line tools. Its tooling is the tooling of `typescript-app-template`, the template for web apps: the same pinned versions, the same lint rules and the same strict TypeScript flags.

<!-- template-only:end -->

## Stack

- Node 26, pnpm 12, TypeScript 7 (strict), run by Node directly with no build step (ADR 0002)
- Crust for commands, arguments, flags and help (ADR 0001), Zod 4 for validation
- Vitest for tests
- Oxlint (type-aware) and Oxfmt for lint and format, Fallow and ast-grep for analysis

All dependencies are pinned to exact versions.

## Prerequisites

- [mise](https://mise.jdx.dev/getting-started.html), activated in your shell. It is the one supported way to get Node and pnpm: `mise.toml` pins Node 26.13.1 (the `engines.node` field in `package.json`) and pnpm 12.23.0 (the `packageManager` field), and `mise install` installs both.

`scripts/doctor` checks the machine: mise and the Node and pnpm versions. It prints the fix for each failed check and exits non-zero. It is a shell script, so it runs when pnpm itself is broken.

<!-- template-only:start -->

## Starting a new CLI App

1. On GitHub, choose "Use this template" on this repository and create the CLI App's repository. Clone it.
2. Run `pnpm init:project <name>` in the clone, **before** `pnpm install`: it needs only Node, no installed dependencies. `<name>` is lowercase letters, digits and single hyphens (`my-tool`). Without a name it asks for one in a terminal (or with `--interactive`).
3. Setup replaces the Template's name in `package.json` (the package name and the command name in `bin`), the `README.md` title and the `AGENTS.md` title, and prints every line it changed. It removes everything only the Template needs (`scripts/template/`, the sync, check and setup-test scripts, the setup command's own tests, `.github/workflows/drift.yml` and the CI `setup` and `shared` jobs) and writes `config/setup.json`, the setup record. Review it with `git diff`, then commit.
4. Run `pnpm install`, then `pnpm check:full`. To start without the Example feature, see "Removing the Example feature" in `AGENTS.md`.

Running setup again with the same name changes nothing; with another name it is an error. Until it has run, CI fails in every repository but this one (the Template-name guard). `pnpm test:setup` sets up a fresh copy of `HEAD` and runs that CLI App's `check:full` and its renamed command; it is slow and runs in the Template-only `setup` CI job.
<!-- template-only:end -->

## Quick start

```sh
mise install
pnpm install --frozen-lockfile
scripts/doctor
pnpm check      # format check, lint, glossary check, typecheck, unit tests
```

Run `pnpm check:full` before opening a pull request.

## Run the CLI

```sh
./src/cli.ts slug make "Hello, World!"   # prints hello-world
```

`src/cli.ts` is the entry point. Node runs it as it is, so there is nothing to build first. `--help` works on the CLI and on every command, and `--version` prints the version from `package.json`.

`slug` is the Example feature. Each Command has a folder of its own under its feature (`src/features/slug/make/`) holding the Command and its input schema. A Command returns a result (`src/lib/command-result.ts`) and prints nothing itself: `src/cli.ts` writes results to stdout with exit code 0 and expected failures to stderr with exit code 1. Exit code 2 is a usage error.

## Install on your PATH

```sh
pnpm install:bin     # links ~/.local/bin/<command> to src/cli.ts
pnpm uninstall:bin   # removes that link, and only that link
```

Both take `--dir <directory>` in place of `~/.local/bin` (`pnpm install:bin --dir /some/dir`). The command name is read from `bin` in `package.json`. Running install twice, or uninstall with nothing installed, changes nothing and says so; a file at the target that the script did not create is never replaced or removed. `~/.local/bin` must be on your `PATH`. The install is a symlink, and ADR 0002 sets three conditions for it:

- The clone stays where it is, with its dependencies installed. The command is the clone.
- The command runs on the `node` found on `PATH` where you run it, the machine's default Node, not the version this repository pins. That Node must strip types.
- Installing from a registry is not supported: Node refuses to strip types under `node_modules`.

## Scripts

| Script                           | Does                                                        |
| -------------------------------- | ----------------------------------------------------------- |
| `pnpm install:bin`               | Link the command into `~/.local/bin` (`--dir` to change)    |
| `pnpm uninstall:bin`             | Remove that link (`--dir` to change)                        |
| `pnpm check`                     | Format check, lint, glossary check, typecheck, unit tests   |
| `pnpm check:full`                | `check`, integration tests, Fallow, before a pull request   |
| `pnpm format`, `pnpm lint:fix`   | Rewrite files (the checks never do)                         |
| `pnpm format:check`, `pnpm lint` | Check the format and the lint rules without changing a file |
| `pnpm lint:glossary`             | Reject names that use a term `GLOSSARY.md` says to avoid    |
| `pnpm typecheck`                 | Type-check every TypeScript file, the scripts included      |
| `pnpm test`                      | The unit tests, then the integration tests                  |
| `pnpm test:unit`                 | Unit tests (Vitest, `*.test.ts`)                            |
| `pnpm test:integration`          | The real command as a subprocess (`*.integration.test.ts`)  |
| `pnpm fallow`, `pnpm ast-grep`   | Code analysis                                               |

<!-- template-only:start -->

Template-only scripts, which setup removes:

| Script              | Does                                                              |
| ------------------- | ----------------------------------------------------------------- |
| `pnpm test:setup`   | Set up a fresh copy of `HEAD` and run that CLI App's `check:full` |
| `pnpm check:shared` | Compare the Shared files with the web Template                    |
| `pnpm check:drift`  | Compare with the web Template's `main`                            |
| `pnpm sync:shared`  | Rewrites files: copy the Shared files again                       |

<!-- template-only:end -->

<!-- template-only:start -->

## Shared configuration

The Shared files are copied unchanged from `typescript-app-template`: the two config bases, `config/ast-grep/sgconfig.yml`, `scripts/doctor`, `scripts/worktree-new`, `mise.toml`, the shared coding standards and the agent workspace (`docs/agents/`, `.claude/`, `.worktreeinclude`). `AGENTS.md` lists every one. A Shared file is never edited here: change it there first, then copy it again. The root `.oxlintrc.json` and `tsconfig.json` extend the two bases and hold what only a command-line tool needs.

Not shared, and kept in step by hand: `README.md`, `AGENTS.md`, `CLAUDE.md`, `GLOSSARY.md`, `package.json`, the lockfile, the CI workflow, `vitest.config.ts`, the ADRs, `.oxfmtrc.json`, `.gitignore`, `config/.fallowrc.json`, `config/ast-grep/rules/`, `docs/development/worktrees.md` and `docs/development/analysis.md`.

`scripts/template/shared-files.json` is the manifest: the Shared file paths and the full hash of the `typescript-app-template` commit they were copied from. `pnpm check:shared` compares the working tree with that commit and fails, naming each file, when one differs or is missing on either side. It reads the public GitHub repository by default; `pnpm check:shared --source <path>` reads a local checkout instead (the commit must be in it). It needs only Node, no installed dependencies. `--working-tree` (with `--source`) compares against the checkout's files on disk instead of a commit.

### Taking a web Template change

1. Make and merge the change in `typescript-app-template`.
2. Run `pnpm sync:shared --commit <full hash of the web Template commit>`. It copies every manifest path from that commit, deletes a file the web Template no longer has under a shared folder, rewrites the manifest's `commit` and prints each file it changed. A manifest path the web Template lacks at that commit is an error that names the path and changes nothing. Use `--source <path>` to read a local checkout (then `--commit` may be any revision in it); GitHub needs the full hash.
3. Run `pnpm check:shared` (it must pass), review `git diff`, and update the parts kept by hand if the change calls for it.

To try an uncommitted web Template change in both templates, run `pnpm sync:shared --source <path>` with no `--commit`: it copies the checkout's files as they are on disk and records the checkout's `HEAD` in the manifest, which is the commit the edit sits on, not one that holds it. Check it with `pnpm check:shared --source <path> --working-tree`; the plain check fails until the change is committed there and synced again by commit. Do not commit a manifest recorded this way.

Everything under `scripts/template/` is Template-only: a CLI App generated from this template does not keep it.
<!-- template-only:end -->

## CI

`.github/workflows/ci.yml` runs on pull requests and pushes to `main`: a frozen-lockfile install, then `pnpm check:full`, the same gate as local work. Its `labels` job creates the triage labels on every push to `main`.

<!-- template-only:start -->

Three more pieces are Template-only. The `setup` job runs `pnpm test:setup` and is skipped in any other repository. The `shared` job runs `pnpm check:shared` (it reads the public web Template from GitHub, so it is not part of `check:full`) and is skipped in any other repository. The Template-name guard (`scripts/check-template-name.ts`, a step of the `check` job) runs in every repository but the CLI Template and fails, naming each file and line, while the Template's name is still present: it is how CI reminds you to run setup. It needs only Node and git.
<!-- template-only:end -->

<!-- template-only:start -->

`pnpm check:drift` is the check the scheduled `Drift` workflow runs (`.github/workflows/drift.yml`, daily and by hand, only in the CLI Template, no secret beyond the default token). It compares the Shared files with the web Template's `main`, not the manifest's commit, and compares the exact versions of every dependency both `package.json` files list plus the Node and pnpm pins (`mise.toml`, `engines.node`, `packageManager`). A dependency only one template lists is not drift. It names each differing file and each differing version with both values, and exits 1 on any difference, 2 on a usage error and 3 when the comparison could not be made (a file cannot be read or the web Template cannot be fetched). On exit 1 the workflow opens one issue, `Drift from the web Template`, and a later failure rewrites that issue's body instead of opening another; it does not close the issue when drift is gone. On exit 3 it opens no issue and only fails the run. `--source <path>` reads a local checkout, and `--ref <branch>` a branch other than `main`. Both are Template-only.
<!-- template-only:end -->
