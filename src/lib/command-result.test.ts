import { describe, expect, it } from "vitest";
import { commandResultSchema, toProcessOutput } from "./command-result.ts";

describe("toProcessOutput", () => {
  it("sends a successful result to stdout with exit code 0", () => {
    expect(toProcessOutput({ ok: true, output: "hello-world" })).toEqual({
      stdout: "hello-world\n",
      stderr: "",
      exitCode: 0,
    });
  });

  it("sends the diagnostic of a successful result to stderr, beside its output", () => {
    expect(toProcessOutput({ ok: true, output: "hello", diagnostic: "Cut." })).toEqual({
      stdout: "hello\n",
      stderr: "Cut.\n",
      exitCode: 0,
    });
  });

  it("sends an expected failure to stderr only, with exit code 1", () => {
    expect(toProcessOutput({ ok: false, message: "Not a Slug." })).toEqual({
      stdout: "",
      stderr: "Not a Slug.\n",
      exitCode: 1,
    });
  });
});

describe("commandResultSchema", () => {
  it("accepts a successful result with or without a diagnostic", () => {
    expect(commandResultSchema.safeParse({ ok: true, output: "a" }).success).toBe(true);
    expect(commandResultSchema.safeParse({ ok: true, output: "a", diagnostic: "b" }).success).toBe(
      true,
    );
  });

  it("rejects a failure that carries output", () => {
    expect(commandResultSchema.safeParse({ ok: false, output: "a" }).success).toBe(false);
  });
});
