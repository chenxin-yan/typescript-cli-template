import { describe, expect, it } from "vitest";
import { runCli } from "../../../lib/testing/run-cli.ts";

describe("slug make", () => {
  it("prints the Slug of the text on stdout and exits 0", async () => {
    const run = await runCli(["slug", "make", "Hello, World!"]);

    expect(run).toEqual({ stdout: "hello-world\n", stderr: "", exitCode: 0 });
  });

  it("cuts the Slug to --max-length characters and leaves no hyphen at the end", async () => {
    const run = await runCli(["slug", "make", "The Quick Brown Fox", "--max-length", "10"]);

    expect(run).toEqual({ stdout: "the-quick\n", stderr: "", exitCode: 0 });
  });

  it("describes its argument and its flag under --help", async () => {
    const run = await runCli(["slug", "make", "--help"]);

    expect(run.stdout).toContain("slug make <text>");
    expect(run.stdout).toContain("--max-length");
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });
});
