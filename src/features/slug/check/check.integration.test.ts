import { describe, expect, it } from "vitest";
import { runCli } from "../../../lib/testing/run-cli.ts";

describe("slug check", () => {
  it("prints the text on stdout and exits 0 when it is already a Slug", async () => {
    const run = await runCli(["slug", "check", "hello-world"]);

    expect(run).toEqual({ stdout: "hello-world\n", stderr: "", exitCode: 0 });
  });

  it("fails with a message on stderr, nothing on stdout and no stack trace when it is not", async () => {
    const run = await runCli(["slug", "check", "Hello, World!"]);

    expect(run).toEqual({
      stdout: "",
      stderr: 'Not a Slug: "Hello, World!". Did you mean "hello-world"?\n',
      exitCode: 1,
    });
  });

  it("fails without a suggestion when no Slug can be made from the text", async () => {
    const run = await runCli(["slug", "check", "?!"]);

    expect(run).toEqual({ stdout: "", stderr: 'Not a Slug: "?!".\n', exitCode: 1 });
  });

  it("describes its argument under --help", async () => {
    const run = await runCli(["slug", "check", "--help"]);

    expect(run.stdout).toContain("slug check <text>");
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });
});
