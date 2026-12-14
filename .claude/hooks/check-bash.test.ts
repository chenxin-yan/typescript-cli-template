import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The seam is the hook process: JSON on stdin, an optional deny decision on stdout.
const hook = resolve(".claude/hooks/check-bash.mjs");

function run(stdin: string) {
  const result = spawnSync("node", [hook], { input: stdin, encoding: "utf8" });
  return { status: result.status, out: result.stdout };
}

function runCommand(command: string) {
  return run(JSON.stringify({ tool_input: { command } }));
}

function denied(command: string): boolean {
  const { out } = runCommand(command);
  if (out === "") return false;
  const parsed: unknown = JSON.parse(out);
  return (
    typeof parsed === "object" &&
    parsed !== null &&
    "hookSpecificOutput" in parsed &&
    typeof parsed.hookSpecificOutput === "object" &&
    parsed.hookSpecificOutput !== null &&
    "permissionDecision" in parsed.hookSpecificOutput &&
    parsed.hookSpecificOutput.permissionDecision === "deny"
  );
}

describe("check-bash hook", () => {
  it.each([
    "docker builder prune",
    "docker builder prune -af",
    "docker system prune --all --volumes",
    "docker volume prune -f",
    "docker  system   prune",
    "cd app && docker system prune -f",
    "pnpm test; docker volume prune",
    "pkill -f node",
    "pkill -f tsc",
    "pkill -9 -f vitest",
    "pkill --full oxlint",
  ])("denies %s", (command) => {
    expect(denied(command)).toBe(true);
  });

  it.each([
    "docker ps",
    "docker compose up --build",
    "docker compose down",
    "docker build -t app .",
    "docker rm -f my-container",
    "docker volume ls",
    "docker volume rm app_data",
    "docker system df",
    "kill 12345",
    "kill -9 12345",
    'pkill -f "vitest --project unit"',
    "pkill node-for-this-worktree",
    "echo docker system prune",
    "git commit -m 'docker builder prune is banned'",
    "pnpm check:full",
  ])("allows %s", (command) => {
    expect(denied(command)).toBe(false);
  });

  it("exits cleanly with no output when the payload is not the expected shape", () => {
    for (const stdin of ["not json", "[]", "{}", JSON.stringify({ tool_input: { command: 5 } })]) {
      expect(run(stdin)).toEqual({ status: 0, out: "" });
    }
  });
});
