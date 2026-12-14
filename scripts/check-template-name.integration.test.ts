import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KEEPS_TEMPLATE_NAME, TEMPLATE_NAME } from "./setup.ts";

const CI = ".github/workflows/ci.yml";

const entry = resolve(import.meta.dirname, "check-template-name.ts");

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "template-name-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function git(...args: string[]) {
  const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  expect(result.status).toBe(0);
}

/** Commits the files to a new git repository, then runs the guard in it. */
function guard(files: Record<string, string>) {
  git("init", "--quiet");
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  git("add", "-A");
  const result = spawnSync(process.execPath, [entry], { cwd: dir, encoding: "utf8" });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

describe("the Template-name guard", () => {
  it("passes when no file names the Template", () => {
    expect(guard({ "README.md": "# my-tool\n" }).status).toBe(0);
  });

  it("fails, naming each file and line, and says to run setup", () => {
    const result = guard({
      "README.md": `# ${TEMPLATE_NAME}\n`,
      "docs/a.md": `ok\nsee ${TEMPLATE_NAME}\n`,
    });
    expect(result.status).toBe(1);
    expect(result.err).toContain(`README.md:1:# ${TEMPLATE_NAME}`);
    expect(result.err).toContain(`docs/a.md:2:see ${TEMPLATE_NAME}`);
    expect(result.err).toContain("pnpm init:project <name>");
  });

  it.each(KEEPS_TEMPLATE_NAME)("lets %s name the Template", (path) => {
    expect(guard({ [path]: `${TEMPLATE_NAME}\n`, "README.md": "# my-tool\n" }).status).toBe(0);
  });

  it("lets the CI workflow name the Template in its github.repository conditions only", () => {
    const condition = `    if: github.repository != '${TEMPLATE_NAME}'\n`;
    expect(guard({ [CI]: condition, "README.md": "# my-tool\n" }).status).toBe(0);
  });

  it("fails on any other line of the CI workflow that names the Template", () => {
    const condition = `    if: github.repository != '${TEMPLATE_NAME}'\n`;
    const result = guard({ [CI]: `# built from ${TEMPLATE_NAME}\n${condition}` });
    expect(result.status).toBe(1);
    expect(result.err).toContain(`${CI}:1:# built from ${TEMPLATE_NAME}`);
    expect(result.err).not.toContain(`${CI}:2:`);
  });

  it("exempts no other file, Shared files included", () => {
    const result = guard({ "docs/agents/domain.md": `${TEMPLATE_NAME}\n` });
    expect(result.status).toBe(1);
  });
});
