import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// The seam is the hook process: JSON on stdin, an optional deny decision on stdout.
const hook = resolve(".claude/hooks/check-subagent.mjs");

function run(stdin: string) {
  const result = spawnSync("node", [hook], { input: stdin, encoding: "utf8" });
  return { status: result.status, out: result.stdout };
}

function runWith(toolInput: Record<string, unknown>) {
  return run(JSON.stringify({ tool_input: toolInput }));
}

function denial(out: string): string | undefined {
  if (out === "") return undefined;
  const parsed: unknown = JSON.parse(out);
  if (typeof parsed !== "object" || parsed === null || !("hookSpecificOutput" in parsed)) return;
  const output = parsed.hookSpecificOutput;
  if (typeof output !== "object" || output === null) return;
  return "permissionDecisionReason" in output && typeof output.permissionDecisionReason === "string"
    ? output.permissionDecisionReason
    : undefined;
}

describe("check-subagent hook", () => {
  it.each([{}, { subagent_type: "general-purpose" }, { subagent_type: "claude" }])(
    "denies a generic subagent %j",
    (toolInput) => {
      expect(denial(runWith(toolInput).out)).toContain("Use a role agent");
    },
  );

  it("allows a role agent without a model", () => {
    expect(runWith({ subagent_type: "implementer" })).toEqual({ status: 0, out: "" });
  });

  it("allows the opus override on implementer only", () => {
    expect(runWith({ subagent_type: "implementer", model: "opus" }).out).toBe("");
    expect(denial(runWith({ subagent_type: "explorer", model: "opus" }).out)).toContain(
      "Don't override the model",
    );
    expect(denial(runWith({ subagent_type: "implementer", model: "haiku" }).out)).toContain(
      "Don't override the model",
    );
  });

  it("treats a missing tool_input as a generic subagent", () => {
    expect(denial(run("{}").out)).toContain("Use a role agent");
  });

  it("ignores input that is not the expected shape, without crashing", () => {
    expect(run("[]")).toEqual({ status: 0, out: "" });
    expect(run(JSON.stringify({ tool_input: { subagent_type: 5 } }))).toEqual({
      status: 0,
      out: "",
    });
  });
});
