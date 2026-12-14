# Worktrees

All feature work happens in one git worktree per issue (the web Template's ADR 0003, which this repository follows), so the Integration checkout stays on a clean `main` and several agents can work at once. Run every command from the worktree, not the Integration checkout.

## Create

```sh
scripts/worktree-new <issue> <slug>
```

This makes `.claude/worktrees/<issue>-<slug>` on branch `<issue>-<slug>` from `origin/main`.
`WORKTREE_BASE` overrides the base ref. Set it to `origin/<branch>` to base the worktree on another branch, such as a spec's integration branch: `WORKTREE_BASE=origin/2-my-spec scripts/worktree-new 7 some-slug`. Unset, the base is the remote's default branch (`origin/main`).

The script then:

- copies the gitignored files listed in `.worktreeinclude` (`.env`, `.env.local`),
- installs dependencies with pnpm,
- runs `scripts/worktree-new-repo` when the repository has one (this one has none: a worktree needs no setup step of its own), and
- runs `scripts/doctor`, which prints the fix for each failed machine check. The worktree stays in place when a check fails; fix the machine and rerun `scripts/doctor` in it.

Its last line of output is the worktree's path.

## Isolation

Nothing is shared between worktrees, so no coordination is needed. A CLI App listens on nothing and keeps no database, and each worktree has its own `node_modules`. Integration tests run each Command in a fresh temporary directory.

## Run

```sh
pnpm check          # while working
pnpm check:full     # before a PR
```

## Finish

Commit, then push and open a PR whose body says `Closes #<issue>`:

```sh
git push -u origin HEAD:<issue>-<slug>
gh pr create    # body: Closes #<issue>
```

Merge PRs with a merge commit, not a squash, so the cleanup safeguards below can tell the branch is merged.

## Clean up

After the PR merges, from the Integration checkout:

```sh
git worktree remove .claude/worktrees/<issue>-<slug>
git branch -d <issue>-<slug>
```

Git guards the work: `git worktree remove` refuses a worktree with uncommitted changes, and `git branch -d` refuses an unmerged branch. There is no cleanup script. Do not pass `--force` or `-D` unless you mean to throw the work away.
