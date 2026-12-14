#!/usr/bin/env node
// PreToolUse hook on the Agent tool: subagents must use a role agent so the
// model comes from .claude/agents/*.md, not from the parent. See docs/agents/delegation.md.
//
// Input is validated by hand rather than with Zod: this file must run with no dependencies
// installed (a fresh clone, or a worktree before `pnpm install`).

const isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isOptionalString = (value) => value === undefined || typeof value === "string";

/** The `tool_input` of the hook payload, or undefined when the payload is not the expected shape. */
function readToolInput(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(payload)) return undefined;
  const toolInput = payload.tool_input ?? {};
  if (!isRecord(toolInput)) return undefined;
  if (!isOptionalString(toolInput.subagent_type) || !isOptionalString(toolInput.model)) {
    return undefined;
  }
  return toolInput;
}

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

// An unreadable payload is not ours to judge: allow it rather than block every Agent call.
const input = readToolInput(raw);
if (input === undefined) process.exit(0);

const type = input.subagent_type ?? "";
const model = input.model;

const generic = ["", "general-purpose", "claude"];
let reason;
if (generic.includes(type)) {
  reason =
    "Use a role agent so the right model runs: explorer (reading and research, writes notes), " +
    "implementer (one ticket), merger (merge into the integration branch), reviewer (code review). " +
    "Built-in specialists such as Explore, Plan and claude-code-guide, and forks, are also allowed. " +
    "See docs/agents/delegation.md.";
} else if (model && !(type === "implementer" && model === "opus")) {
  reason =
    "Don't override the model: the agent file sets it. The only allowed override is " +
    "model: opus on implementer, for a ticket too hard for Sonnet.";
}

if (reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
}
