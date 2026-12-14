#!/usr/bin/env node
// PreToolUse hook on the Bash tool: deny commands that act machine-wide, because other
// worktrees, agents and containers share the machine. See docs/agents/delegation.md.
//
// Input is validated by hand rather than with Zod: this file must run with no dependencies
// installed (a fresh clone, or a worktree before `pnpm install`).

// A command starts the line or follows a separator, so the same words inside an
// `echo` argument or a commit message do not match.
const START = String.raw`(?:^|[;&|(\n])\s*`;
// A pkill pattern that is one bare word (`node`) matches every such process on the machine.
// A quoted pattern (`"vitest --project unit"`) names one.
const BARE_PATTERN = String.raw`[^\s"'\-;&|]+\s*(?:$|[;&|\n])`;

const rules = [
  {
    pattern: new RegExp(`${START}docker\\s+(?:builder|system|volume)\\s+prune\\b`),
    reason:
      "docker builder, system and volume prune clear caches and volumes that other worktrees and agents use. " +
      "Remove only what you created: docker rm <container>, docker volume rm <name>, docker compose down.",
  },
  {
    pattern: new RegExp(
      `${START}pkill(?:\\s+-\\S+)*?\\s+(?:-[A-Za-z0-9]*f[A-Za-z0-9]*|--full)(?:\\s+-\\S+)*\\s+${BARE_PATTERN}`,
    ),
    reason:
      "pkill -f with a bare word kills that process in every worktree. " +
      'Kill your own by PID (kill <pid>) or match your own full command line in quotes: pkill -f "<command and its arguments>".',
  },
];

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);

/** The Bash `command` of the hook payload, or undefined when the payload is not the expected shape. */
function readCommand(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(payload) || !isRecord(payload.tool_input)) return undefined;
  const { command } = payload.tool_input;
  return typeof command === "string" ? command : undefined;
}

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

// An unreadable payload is not ours to judge: allow it rather than block every Bash call.
const command = readCommand(raw);
if (command === undefined) process.exit(0);

const rule = rules.find(({ pattern }) => pattern.test(command));
if (rule) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: rule.reason,
      },
    }),
  );
}
