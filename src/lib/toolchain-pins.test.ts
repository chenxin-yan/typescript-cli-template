import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const exactVersion = /^\d+\.\d+\.\d+$/;

const packageSchema = z.object({
  engines: z.object({ node: z.string() }),
  packageManager: z.string(),
  dependencies: z.record(z.string(), z.string()),
  devDependencies: z.record(z.string(), z.string()),
});

function readPackage(): z.infer<typeof packageSchema> {
  return packageSchema.parse(JSON.parse(readFileSync(resolve("package.json"), "utf8")));
}

/** The version mise.toml pins for a tool, or "" when it pins none. */
function misePin(tool: string): string {
  const text = readFileSync(resolve("mise.toml"), "utf8");
  return new RegExp(`^${tool} = "([^"]+)"$`, "m").exec(text)?.[1] ?? "";
}

describe("toolchain pins", () => {
  it("states engines.node as the exact Node version mise installs", () => {
    const { engines } = readPackage();
    expect(engines.node).toMatch(exactVersion);
    expect(engines.node).toBe(misePin("node"));
  });

  it("states packageManager as the exact pnpm version mise installs", () => {
    expect(misePin("pnpm")).toMatch(exactVersion);
    expect(readPackage().packageManager).toBe(`pnpm@${misePin("pnpm")}`);
  });

  it("pins every dependency to an exact version", () => {
    const { dependencies, devDependencies } = readPackage();
    const inexact = Object.entries({ ...dependencies, ...devDependencies }).filter(
      ([, version]) => !exactVersion.test(version),
    );
    expect(inexact).toEqual([]);
  });
});
