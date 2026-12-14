import { describe, expect, it } from "vitest";
import { runCli } from "../../../lib/testing/run-cli.ts";

describe("slug make", () => {
  it("prints the Slug of the text on stdout and exits 0", async () => {
    const run = await runCli(["slug", "make", "Hello, World!"]);

    expect(run).toEqual({ stdout: "hello-world\n", stderr: "", exitCode: 0 });
  });

  it("cuts the Slug to --max-length characters and leaves no hyphen at the end", async () => {
    const run = await runCli(["slug", "make", "The Quick Brown Fox", "--max-length", "10"]);

    expect(run).toMatchObject({ stdout: "the-quick\n", exitCode: 0 });
  });

  it("says on stderr that it cut the Slug, keeping the Slug alone on stdout", async () => {
    const run = await runCli(["slug", "make", "The Quick Brown Fox", "--max-length", "10"]);

    expect(run).toEqual({
      stdout: "the-quick\n",
      stderr: "Cut to at most 10 characters; the full Slug has 19.\n",
      exitCode: 0,
    });
  });

  it("says nothing on stderr when the Slug fits", async () => {
    const run = await runCli(["slug", "make", "Hello", "--max-length", "10"]);

    expect(run).toEqual({ stdout: "hello\n", stderr: "", exitCode: 0 });
  });

  it("describes its argument and its flag under --help", async () => {
    const run = await runCli(["slug", "make", "--help"]);

    expect(run.stdout).toContain("slug make <text>");
    expect(run.stdout).toContain("--max-length");
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });
});
