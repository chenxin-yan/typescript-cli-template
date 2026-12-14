# Delegation

Build a spec's tickets with `/implement-spec`, and a single issue with `/implement`. This doc covers only what `/implement-spec` leaves to the repo; where the two disagree, the skill wins.

## Roles

Every subagent uses a role agent from `.claude/agents/`, which sets its model. Pass `subagent_type` and leave out `model`.

| Role                                                                      | `subagent_type` | Model  |
| ------------------------------------------------------------------------- | --------------- | ------ |
| `/implement-spec` exploration subagent, `/research` background agent      | `explorer`      | sonnet |
| `/implement-spec` implementer subagents, including the post-review fix-up | `implementer`   | sonnet |
| `/implement-spec` merger subagent                                         | `merger`        | sonnet |
| `/code-review` Standards and Spec sub-agents                              | `reviewer`      | opus   |

The one allowed override is `model: "opus"` on `implementer`, for a ticket too hard for Sonnet. The `PreToolUse` hook in `.claude/settings.json` (`.claude/hooks/check-subagent.mjs`) enforces this: it denies generic subagents (`general-purpose`, or no `subagent_type`) and any other model override. Built-in specialists (`Explore`, `Plan`, `claude-code-guide`) and forks are allowed.

## Worktrees and branches

Implementers are Agent calls with `isolation: "worktree"`, run in the background. Claude Code picks the worktree's folder, and it is not always under `.claude/worktrees/`: it can be a sibling folder, `../<repo>.agent-<id>`, next to the Integration checkout. Find yours with `git rev-parse --show-toplevel`, never assume the path. The worktree may lack `node_modules`, the files in `.worktreeinclude` and whatever the repo's own setup steps provide, so run `pnpm install --frozen-lockfile`, `scripts/worktree-new-repo` when the repo has one, and `scripts/doctor` first. Each implementer pushes its work to a branch named `<issue>-<slug>`.

## A single issue

`/implement` builds one issue without an integration branch:

1. Make the worktree with `scripts/worktree-new <issue> <slug>`, which bases branch `<issue>-<slug>` on `origin/main`.
2. Run the gate below until it exits 0, then commit.
3. Push with `git push -u origin HEAD:<issue>-<slug>`.
4. Open a draft PR whose body says `Closes #<issue>`: `gh pr create --draft`.

## Integration worktree and gate

The integration branch lives in its own worktree, `.claude/worktrees/<spec>-integration`, and the Integration checkout stays on `main`. The merger works there.

The gate is `pnpm check:full` exiting 0, plus any further check `AGENTS.md` names under "Scripts". Implementers run it before pushing; the merger runs it before pushing the integration branch. Evidence of each acceptance criterion goes in a comment on its ticket.

Machine-wide commands are shared by every worktree, so the `PreToolUse` Bash hook (`.claude/hooks/check-bash.mjs`) denies the ones that would reach into other worktrees, such as `pkill -f <bare word>`; the hook file lists them. Remove only what you created and kill by PID.

## Pushing

Each implementer pushes its branch (`git push -u origin HEAD:<issue>-<slug>`) before reporting done, and the merger pushes the integration branch after every merge. Pushing is the worker's real deliverable. Claude Code automatically removes a subagent's worktree only when it has no changes; a worktree with commits is kept, but only on this machine, and `/implement-spec` deletes every implementer worktree in its cleanup step. The pushed branch is the copy that survives.

## Closing work

This repo closes work through PRs, so always open the draft PR from the integration branch (step 3 of `/implement-spec`). Its body says `Closes #<n>` for the spec and every ticket, so merging it closes them all. Finish that PR as `AGENTS.md` says under "Worktrees", labels included; the ticket PRs need no label.
