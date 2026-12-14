import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runCli } from "./lib/testing/run-cli.ts";

// These tests name no Command, so they still hold once the Example feature is removed.

const packageJson = z
  .object({ name: z.string(), version: z.string() })
  .parse(JSON.parse(readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")));

const escape = String.fromCodePoint(27);
// A colour is a style from the colour ranges (foreground, background, bright, 256-colour and
// true-colour); bold and dim are not colours.
const colourCode = new RegExp(`${escape}\\[(?:3[0-8]|4[0-8]|9[0-7]|10[0-7])[;m]`);

describe("the CLI", () => {
  it("prints its help under --help", async () => {
    const run = await runCli(["--help"]);

    expect(run.stdout).toContain(`${packageJson.name} - `);
    expect(run.stdout).toContain("Usage:");
    expect(run).toMatchObject({ stderr: "", exitCode: 0 });
  });

  it("prints the version from package.json under --version", async () => {
    const run = await runCli(["--version"]);

    expect(run).toEqual({
      stdout: `${packageJson.name} v${packageJson.version}\n`,
      stderr: "",
      exitCode: 0,
    });
  });

  it("names a wrong flag in one line, shows usage and exits 2", async () => {
    const run = await runCli(["--bogus"]);

    const [firstLine, secondLine] = run.stderr.split("\n");
    expect(firstLine).toBe('Error: Unknown flag "--bogus".');
    expect(secondLine).toBe("");
    expect(run.stderr).toContain(`Usage:\n  ${packageJson.name}`);
    expect(run).toMatchObject({ stdout: "", exitCode: 2 });
  });

  describe("colour", () => {
    it("is absent from piped output, in help and in a usage error", async () => {
      const help = await runCli(["--help"]);
      const failure = await runCli(["--bogus"]);

      expect(help.stdout).not.toContain(escape);
      expect(failure.stderr).not.toContain(escape);
    });

    it("is present in a terminal", async () => {
      const run = await runCli(["--help"], { terminal: true });

      expect(run.stdout).toMatch(colourCode);
    });

    it("is absent from a terminal when NO_COLOR is set", async () => {
      const run = await runCli(["--help"], { terminal: true, env: { NO_COLOR: "1" } });

      expect(run.stdout).toContain("Usage:");
      expect(run.stdout).not.toMatch(colourCode);
    });

    it("is present in a usage error in a terminal", async () => {
      const run = await runCli(["--bogus"], { terminal: true });

      expect(run.stdout).toContain('Error: Unknown flag "--bogus".');
      expect(run.stdout).toMatch(colourCode);
      expect(run.exitCode).toBe(2);
    });

    it("is absent from a usage error in a terminal when NO_COLOR is set", async () => {
      const run = await runCli(["--bogus"], { terminal: true, env: { NO_COLOR: "1" } });

      expect(run.stdout).toContain('Error: Unknown flag "--bogus".');
      expect(run.stdout).not.toMatch(colourCode);
      expect(run.exitCode).toBe(2);
    });
  });
});
