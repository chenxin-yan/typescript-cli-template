import { describe, expect, it } from "vitest";
import { compareVersions, readVersions } from "./versions.ts";

const mise = '[tools]\nnode = "26.13.1"\npnpm = "12.23.0"\n';

function packageJson(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    engines: { node: "26.13.1" },
    packageManager: "pnpm@12.23.0",
    dependencies: { zod: "4.6.7" },
    devDependencies: { vitest: "5.1.2" },
    ...overrides,
  });
}

function versionsOf(text: string, miseText = mise): Record<string, string> {
  const result = readVersions(text, miseText);
  if (!result.ok) {
    throw new Error(result.message);
  }
  return result.versions;
}

describe("readVersions", () => {
  it("collects dependencies from both sections and the Node and pnpm pins", () => {
    expect(versionsOf(packageJson())).toEqual({
      zod: "4.6.7",
      vitest: "5.1.2",
      "mise.toml node": "26.13.1",
      "mise.toml pnpm": "12.23.0",
      "engines.node": "26.13.1",
      "packageManager pnpm": "12.23.0",
    });
  });

  it("leaves out a pin the file does not state", () => {
    const versions = versionsOf(JSON.stringify({ dependencies: { zod: "4.6.7" } }), "");
    expect(versions).toEqual({ zod: "4.6.7" });
  });

  it("rejects package.json that is not valid JSON", () => {
    const result = readVersions("{", mise);
    expect(result.ok).toBe(false);
  });

  it("rejects a dependency whose version is not a string", () => {
    const result = readVersions(packageJson({ dependencies: { zod: 4 } }), mise);
    expect(result.ok).toBe(false);
  });
});

describe("compareVersions", () => {
  it("reports nothing when every shared name has the same version", () => {
    expect(compareVersions({ zod: "4.6.7" }, { zod: "4.6.7" })).toEqual([]);
  });

  it("reports a differing version by name with both versions", () => {
    expect(compareVersions({ zod: "4.6.7" }, { zod: "4.7.0" })).toEqual([
      { name: "zod", here: "4.6.7", there: "4.7.0" },
    ]);
  });

  it("does not report a name present on one side only", () => {
    expect(
      compareVersions({ zod: "4.6.7", crust: "1.0.0" }, { zod: "4.6.7", next: "16.0.0" }),
    ).toEqual([]);
  });

  it("reports every difference, sorted by name", () => {
    const here = { vitest: "5.1.2", zod: "4.6.7", "engines.node": "26.13.1" };
    const there = { vitest: "5.2.0", zod: "4.6.8", "engines.node": "26.14.0" };
    expect(compareVersions(here, there).map((difference) => difference.name)).toEqual([
      "engines.node",
      "vitest",
      "zod",
    ]);
  });
});
