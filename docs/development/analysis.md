# Code analysis: Fallow and ast-grep

Both tools are pinned devDependencies.

## Fallow

`pnpm fallow` finds unused files, exports, types and dependencies, duplicated code and overly complex functions. It exits non-zero on any error-level finding, and `pnpm check:full` and CI run it. Run it before opening a PR; fix the code rather than adding an ignore.

- Config is `config/.fallowrc.json`; `pnpm fallow` passes it with `--config`. Its paths resolve from the repo root (the working directory), not from `config/`. Every setting departs from Fallow's defaults, so each is a recorded deviation with its reason. None is an ADR: each is a reversible setting, not a decision that shapes the CLI Template.
  - `ignorePatterns`: `.claude/**` is agent configuration (hooks, role agents), not App code.
  - `health.maxCrap: 0`: turns off the CRAP score. CRAP combines complexity with test coverage, and this repo produces no coverage data (no coverage provider is installed), so without coverage every function is scored as untested. The cyclomatic and cognitive limits still apply. Revisit it only if you add coverage reporting.
- Useful commands: `pnpm fallow dead-code --trace <file>:<export>` (who uses this?), `pnpm fallow list --entry-points`, `pnpm fallow dupes`, `pnpm fallow health`.
- The `[WARN] Failed to replace env in config` lines about `.npmrc` tokens come from the machine's npm config, not this repo.

## ast-grep

`pnpm ast-grep` runs the `ast-grep` binary (not the deprecated `sg`). Use it for structural search and codebase-wide rewrites where grep would match text instead of syntax. `pnpm check` (and so `check:full` and CI) also runs `pnpm lint:glossary` (`ast-grep scan -c config/ast-grep/sgconfig.yml`) with the one rule in `config/ast-grep/rules/`, described below.

Search, here for every `spawnSync` call:

```sh
pnpm ast-grep run --pattern 'spawnSync($$$ARGS)' --lang ts src
```

Rewrite. Dry run by default, which prints a diff; add `-U` to apply it:

```sh
pnpm ast-grep run --pattern 'readFileSync($PATH)' --rewrite 'readFileSync($PATH, "utf8")' --lang ts src
```

`$NAME` matches one node and `$$$NAME` matches any number. Review the diff, apply with `-U`, then run `pnpm check`.

### Glossary rule

`config/ast-grep/rules/glossary-avoided-terms.yml` (loaded through `config/ast-grep/sgconfig.yml`, whose `ruleDirs` resolve from its own folder) fails `pnpm lint:glossary` on a name this repo declares that uses a term `GLOSSARY.md` lists as _Avoid_, for example `projectName` or `AppInstance` where the glossary says CLI App. Rename it to the glossary term.

- It checks declarations only (variables, functions, parameters, classes, types, properties, methods, object keys), so a library's own names such as `testInfo.project` pass. Silence a name you cannot change with `// ast-grep-ignore: glossary-avoided-terms` on the line above; `vitest.config.ts` does this for Vitest's `projects` option.
- It matches one word of a camelCase, snake_case or UPPER_CASE name, so `projectName` fails and `projection` passes.
- It covers single-word terms. A multi-word avoided term (`sample app`) is not checked. `src/lib/glossary-avoided-terms.test.ts` fails when the rule's word list and the glossary's drift apart, so add a new avoided word to both.
- The rule file is this repository's own and is not a Shared file: it holds this glossary's terms. `config/ast-grep/sgconfig.yml` is a Shared file; it parses `.ts` files with the TSX grammar so one rule covers both.
