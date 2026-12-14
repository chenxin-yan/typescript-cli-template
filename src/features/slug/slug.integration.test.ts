import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runCli } from "../../lib/testing/run-cli.ts";

// The command conventions as a user meets them through the Example feature's Commands. Each
// Command's own behaviour is tested beside it.

const { name } = z
  .object({ name: z.string() })
  .parse(JSON.parse(readFileSync(resolve(import.meta.dirname, "../../../package.json"), "utf8")));

describe("the slug Command group", () => {
  it("is listed under the CLI's --help", async () => {
    const run = await runCli(["--help"]);

    expect(run.stdout).toMatch(/^\s+slug\s/m);
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });

  it("prints its help on stdout and exits 0 when run with no subcommand", async () => {
    const run = await runCli(["slug"]);

    expect(run.stdout).toContain(`${name} slug <command>`);
    expect(run.stdout).toMatch(/^\s+make\s/m);
    expect(run.stdout).toMatch(/^\s+check\s/m);
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });
});

describe("a usage error", () => {
  it("names an unknown command in one line, shows usage and exits 2", async () => {
    const run = await runCli(["nope"]);

    const [firstLine, secondLine] = run.stderr.split("\n");
    expect(firstLine).toBe('Error: Unknown command "nope".');
    expect(secondLine).toBe("");
    expect(run.stderr).toContain(`Usage:\n  ${name} <command>`);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  it("names an unknown subcommand and suggests the nearest one", async () => {
    const run = await runCli(["slug", "mak"]);

    expect(run.stderr.split("\n")[0]).toBe('Error: Unknown command "mak". Did you mean "make"?');
    expect(run.stderr).toContain(`Usage:\n  ${name} slug <command>`);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  it("names a wrong flag in one line, shows the usage of the Command and exits 2", async () => {
    const run = await runCli(["slug", "make", "Hello", "--bogus"]);

    const [firstLine, secondLine] = run.stderr.split("\n");
    expect(firstLine).toBe('Error: Unknown flag "--bogus".');
    expect(secondLine).toBe("");
    expect(run.stderr).toContain(`Usage:\n  ${name} slug make <text>`);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  it("names a missing argument in one line, shows the usage of the Command and exits 2", async () => {
    const run = await runCli(["slug", "make"]);

    const [firstLine, secondLine] = run.stderr.split("\n");
    expect(firstLine).toBe("Error: Missing argument <text>.");
    expect(secondLine).toBe("");
    expect(run.stderr).toContain(`Usage:\n  ${name} slug make <text>`);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  it("says why an argument is invalid, in one line", async () => {
    const run = await runCli(["slug", "make", "?!"]);

    expect(run.stderr.split("\n")[0]).toBe(
      "Error: Invalid argument <text>: must contain a letter or a digit.",
    );
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  it("says why a flag is invalid, in one line", async () => {
    const run = await runCli(["slug", "make", "Hello", "--max-length", "0"]);

    expect(run.stderr.split("\n")[0]).toMatch(/^Error: .*--max-length.*$/);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });
});
