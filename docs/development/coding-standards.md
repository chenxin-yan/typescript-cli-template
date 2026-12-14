# Coding standards

`/code-review` reviews against this file and against `coding-standards-repo.md` beside it, when the repo has one: that file holds the standards only this repo needs. The compiler and Oxlint enforce what they can; the rest is review.

## Types

- Model the domain with explicit types. Name them in the repo's vocabulary (`GLOSSARY.md`), not `Data` or `Item`.
- Model states that exclude each other as a discriminated union, not a bag of optional fields. Something that is either `open` or `done` is one union of two states, not two booleans.
- Return expected failures as a discriminated-union result (`{ ok: true, ... } | { ok: false, ... }`) instead of throwing. Throw only for bugs.
- Handle every union exhaustively. End a `switch` with a `default` that assigns the value to `never`, so adding a variant breaks the build.
- `config/tsconfig.base.json` has every strict flag on, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`. Do not relax one without recording why.

## Boundaries

- Validate everything that crosses a boundary with Zod: environment variables, file contents, user input, anything read from outside the process. Parse once at the edge and pass typed values inward.
- Derive types from the schema (`z.infer`) rather than writing them twice.

## Forbidden

- No `as` type assertions (except `as const`). Narrow with a check, a type guard or a Zod parse instead.
- No `any`. Use `unknown` and narrow it.
- No suppression comments: no `@ts-ignore`, `@ts-expect-error`, `eslint-disable` or `oxlint-disable`. Fix the cause.
- No non-null assertions (`!`).

## Structure

- Read the surrounding code and follow its pattern before introducing a new one.
