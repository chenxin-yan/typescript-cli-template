import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseEnv } from "./env.ts";

describe("parseEnv", () => {
  it("reads NO_COLOR when it is set to a value", () => {
    expect(parseEnv({ NO_COLOR: "1" })).toEqual({ colour: false });
  });

  it("ignores NO_COLOR when it is empty, as no-color.org says", () => {
    expect(parseEnv({ NO_COLOR: "" })).toEqual({ colour: true });
  });

  it("allows colour when NO_COLOR is not set", () => {
    expect(parseEnv({})).toEqual({ colour: true });
  });

  it("ignores variables it does not list", () => {
    expect(parseEnv({ HOME: "/home/someone", NO_COLOR: "1" })).toEqual({ colour: false });
  });
});

describe("the environment module", () => {
  it("is the only module that reads process.env", () => {
    const root = resolve(import.meta.dirname, "..");
    const readers = readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith(".ts"))
      .map((entry) => resolve(entry.parentPath, entry.name))
      .filter((file) => !file.endsWith("/lib/env.ts") && !file.endsWith("/lib/env.test.ts"))
      .filter((file) =>
        /process\s*(?:\.\s*env|\[\s*["']env["']\s*\])/.test(readFileSync(file, "utf8")),
      );

    expect(readers).toEqual([]);
  });
});
