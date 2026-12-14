# Coding standards: this repo

These add to `coding-standards.md`, which holds the standards shared with the web Template (`typescript-app-template`, its ADR 0008). `/code-review` reviews against both.

## Boundaries

- The boundaries here are command-line arguments and flags, environment variables, and the contents of files a Command reads. Arguments and flags are validated by the Command's definition (Crust, with a Zod schema where a built-in type is not enough, ADR 0001); validate the rest with Zod, as `coding-standards.md` says.
- Parse environment variables in one module, `src/lib/env.ts`, so every variable the App reads is listed in one place. No other module reads `process.env`.
- One exception: the setup command (`pnpm init:project`: `scripts/init-project.ts` and `scripts/setup.ts`) and the Template-name guard (`scripts/check-template-name.ts`) must run with no installed dependencies, so they validate their inputs by hand with type guards instead of Zod.

<!-- template-only:start -->

- The Template-only scripts under `scripts/template/` (the Shared-file check and its manifest parser) follow the same exception.

<!-- template-only:end -->

## Structure

- One folder per Command or feature under `src/`, with its Zod input schema beside it. Shared helpers go in `src/lib/`.
- Define a Command with Crust and in no other way (ADR 0001).
- Keep a Command thin: take the typed input, call the module that does the work, return a typed result.
- A Command returns its outcome and never calls `process.exit`. One place at the entry point turns a result into output and an exit code: 0 for success, 1 for an expected failure, 2 for a usage error.
- Write results to stdout and diagnostics to stderr.
- Use only TypeScript syntax that Node can erase (no `enum`, `namespace` or parameter properties) and write relative imports with their `.ts` extension, because Node runs the source directly (ADR 0002).
