import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const sgConfig = resolve("config/ast-grep/sgconfig.yml");
const ruleFile = resolve("config/ast-grep/rules/glossary-avoided-terms.yml");
const astGrep = resolve("node_modules/.bin/ast-grep");

/** The single-word terms after each `_Avoid_:` in GLOSSARY.md, lower-cased. */
function glossaryTerms(): string[] {
  const text = readFileSync(resolve("GLOSSARY.md"), "utf8");
  return [...text.matchAll(/^_Avoid_: (.+)$/gm)]
    .flatMap((match) => (match[1] ?? "").split(","))
    .map((term) => term.trim().toLowerCase())
    .filter((term) => term !== "" && !term.includes(" "));
}

/** The terms in the rule's lower-case alternative, the first group of words in its regex. */
function ruleTerms(): string[] {
  const rule = readFileSync(ruleFile, "utf8");
  const match = /\(\?:\^\|\[\^A-Za-z\]\)\(\?:([a-z|]+)\)s\?/.exec(rule);
  return (match?.[1] ?? "").split("|");
}

/** Scan a one-file project that uses the repo's rule; returns whether the scan failed. */
function scanFails(source: string): boolean {
  const dir = mkdtempSync(join(tmpdir(), "ast-grep-"));
  mkdirSync(join(dir, "rules"));
  copyFileSync(sgConfig, join(dir, "sgconfig.yml"));
  copyFileSync(ruleFile, join(dir, "rules", "glossary-avoided-terms.yml"));
  writeFileSync(join(dir, "planted.ts"), source);
  return spawnSync(astGrep, ["scan"], { cwd: dir, encoding: "utf8" }).status !== 0;
}

describe("glossary-avoided-terms rule", () => {
  it("lists exactly the single-word terms GLOSSARY.md says to avoid", () => {
    expect(ruleTerms().toSorted()).toEqual(glossaryTerms().toSorted());
  });

  it.each([
    "const starterKit = [];",
    "function addService() {}",
    "type AppInstance = { id: number };",
    "const MAX_PROJECTS = 3;",
    "interface Scaffold { id: number }",
    "export function run(projectName: string) {}",
    "const config = { boilerplate: true };",
  ])("fails on a planted declaration: %s", (source) => {
    expect(scanFails(source)).toBe(true);
  });

  it.each([
    "const commandList = [];",
    "const projection = 1; const servicesque = 1;",
    "expect(value).toBeInstanceOf(Date);",
    "const name = testInfo.project.name;",
    "// ast-grep-ignore: glossary-avoided-terms\nconst projects = [];",
  ])("passes %s", (source) => {
    expect(scanFails(source)).toBe(false);
  });
});
