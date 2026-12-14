import { describe, expect, it } from "vitest";
import { toProcessOutput } from "./command-result.ts";

describe("toProcessOutput", () => {
  it("sends a successful result to stdout with exit code 0", () => {
    expect(toProcessOutput({ ok: true, output: "hello-world" })).toEqual({
      stream: "stdout",
      text: "hello-world\n",
      exitCode: 0,
    });
  });

  it("sends an expected failure to stderr with exit code 1", () => {
    expect(toProcessOutput({ ok: false, message: "Not a Slug." })).toEqual({
      stream: "stderr",
      text: "Not a Slug.\n",
      exitCode: 1,
    });
  });
});
