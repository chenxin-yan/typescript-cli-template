import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { runCli } from "./lib/testing/run-cli.ts";

const packageJson = z
  .object({ name: z.string(), version: z.string() })
  .parse(JSON.parse(readFileSync(resolve(import.meta.dirname, "../package.json"), "utf8")));

describe("the CLI", () => {
  it("lists its commands under --help", async () => {
    const run = await runCli(["--help"]);

    expect(run.stdout).toContain(`${packageJson.name} <command>`);
    expect(run.stdout).toMatch(/^\s+slug\s/m);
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
});
