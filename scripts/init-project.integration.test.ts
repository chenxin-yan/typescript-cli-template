import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TEMPLATE_NAME } from "./setup.ts";

const entry = resolve(import.meta.dirname, "init-project.ts");

const FILES: Record<string, string> = {
  "package.json": `${JSON.stringify(
    {
      name: TEMPLATE_NAME,
      bin: { [TEMPLATE_NAME]: "src/cli.ts" },
      scripts: { check: "x", "check:shared": "y", "sync:shared": "y", "test:setup": "z" },
    },
    null,
    2,
  )}\n`,
  "README.md": `# ${TEMPLATE_NAME}\n\nkeep\n\n<!-- template-only:start -->\nTemplate only\n<!-- template-only:end -->\n\nend\n`,
  "AGENTS.md": `# ${TEMPLATE_NAME}\n\nMentions ${TEMPLATE_NAME} once.\n`,
  "GLOSSARY.md": "# Glossary\n",
  "docs/development/coding-standards-repo.md": "# Standards\n",
  "vitest.config.ts": "// template-only:start\nconst a = 1;\n// template-only:end\nconst b = 2;\n",
  ".github/workflows/ci.yml": "name: CI\n",
  ".github/workflows/drift.yml": "name: Drift\n",
  "scripts/template/check-shared.ts": "",
  "scripts/template/manifest.ts": "",
  "scripts/fresh-copy.setup.test.ts": "",
  "scripts/setup.test.ts": "",
  "scripts/init-project.integration.test.ts": "",
};

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "init-project-"));
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function setup(args: string[], input?: string) {
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd: dir,
    encoding: "utf8",
    ...(input === undefined ? { stdio: ["ignore", "pipe", "pipe"] } : { input }),
  });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

const read = (path: string) => readFileSync(join(dir, path), "utf8");

describe("pnpm init:project <name>", () => {
  it("renames the package, the bin command and both titles, and prints every changed line", () => {
    const result = setup(["my-tool"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(read("package.json"))).toMatchObject({
      name: "my-tool",
      bin: { "my-tool": "src/cli.ts" },
    });
    expect(read("README.md")).toContain("# my-tool\n");
    expect(read("AGENTS.md")).toBe("# my-tool\n\nMentions my-tool once.\n");
    expect(result.out).toContain(
      `package.json:2\n  - "name": "${TEMPLATE_NAME}",\n  + "name": "my-tool",`,
    );
    expect(result.out).toContain(`README.md:1\n  - # ${TEMPLATE_NAME}\n  + # my-tool`);
    expect(result.out).toContain("AGENTS.md:3");
  });

  it("deletes the Template-only files, scripts and marked text, and says so", () => {
    const result = setup(["my-tool"]);
    expect(existsSync(join(dir, "scripts/template"))).toBe(false);
    expect(existsSync(join(dir, "scripts/fresh-copy.setup.test.ts"))).toBe(false);
    expect(existsSync(join(dir, "scripts/setup.test.ts"))).toBe(false);
    expect(existsSync(join(dir, "scripts/init-project.integration.test.ts"))).toBe(false);
    expect(existsSync(join(dir, ".github/workflows/drift.yml"))).toBe(false);
    expect(JSON.parse(read("package.json"))).toMatchObject({ scripts: { check: "x" } });
    expect(read("package.json")).not.toContain("check:shared");
    expect(read("README.md")).not.toContain("Template only");
    expect(read("README.md")).toContain("keep\n\nend\n");
    expect(read("vitest.config.ts")).toBe("const b = 2;\n");
    expect(result.out).toContain("deleted scripts/template");
    expect(result.out).toContain("deleted .github/workflows/drift.yml");
    expect(result.out).toContain("package.json: removed script check:shared");
    expect(result.out).toContain("deleted scripts/template/check-shared.ts");
    expect(result.out).toContain("deleted scripts/template/manifest.ts");
    expect(result.out).toContain("deleted scripts/setup.test.ts");
    expect(result.out).toContain("deleted scripts/init-project.integration.test.ts");
  });

  it("prints every line it removes from marked text, with its path and line number", () => {
    const result = setup(["my-tool"]);
    expect(result.out).toContain(
      "README.md:5\n  - <!-- template-only:start -->\n  - Template only\n  - <!-- template-only:end -->\n  - ",
    );
    expect(result.out).toContain(
      "vitest.config.ts:1\n  - // template-only:start\n  - const a = 1;\n  - // template-only:end",
    );
  });

  it("writes the setup record", () => {
    setup(["my-tool"]);
    expect(JSON.parse(read("config/setup.json"))).toEqual({ name: "my-tool" });
  });

  it("changes nothing and says so when repeated with the same name", () => {
    setup(["my-tool"]);
    const before = snapshot();
    const result = setup(["my-tool"]);
    expect(result.status).toBe(0);
    expect(result.out).toContain('Already set up as "my-tool"');
    expect(snapshot()).toEqual(before);
  });

  it("is an error that changes nothing when repeated with a different name", () => {
    setup(["my-tool"]);
    const before = snapshot();
    const result = setup(["other-tool"]);
    expect(result.status).toBe(1);
    expect(result.err).toContain('already set up as "my-tool"');
    expect(snapshot()).toEqual(before);
  });

  it("rejects an invalid name with the rule, exit 2 and no change", () => {
    const result = setup(["My Tool"]);
    expect(result.status).toBe(2);
    expect(result.err).toContain("lowercase letters, digits and single hyphens");
    expect(read("package.json")).toBe(FILES["package.json"]);
    expect(existsSync(join(dir, "config/setup.json"))).toBe(false);
  });

  it("is an error that changes nothing when package.json scripts holds a non-string value", () => {
    const broken = JSON.stringify({ name: TEMPLATE_NAME, scripts: { check: 1 } });
    writeFileSync(join(dir, "package.json"), broken);
    const result = setup(["my-tool"]);
    expect(result.status).toBe(1);
    expect(result.err).toContain("scripts");
    expect(read("package.json")).toBe(broken);
    expect(existsSync(join(dir, "scripts/template"))).toBe(true);
  });

  it("says why the setup record is invalid", () => {
    mkdirSync(join(dir, "config"));
    writeFileSync(join(dir, "config/setup.json"), '{"name":3}');
    const result = setup(["my-tool"]);
    expect(result.status).toBe(1);
    expect(result.err).toContain("config/setup.json is not a valid setup record");
    expect(result.err).toContain("`name` must be a string");
  });

  it("is a usage error without a name when there is no terminal", () => {
    const result = setup([]);
    expect(result.status).toBe(2);
    expect(result.err).toContain("Usage: pnpm init:project <name>");
  });

  it("is a usage error with two names", () => {
    expect(setup(["a", "b"]).status).toBe(2);
  });

  it("asks for the name under --interactive and gives the same result as the flag", () => {
    const result = setup(["--interactive"], "my-tool\n");
    expect(result.status).toBe(0);
    expect(result.out).toContain("App name: ");
    expect(JSON.parse(read("config/setup.json"))).toEqual({ name: "my-tool" });
  });

  it("rejects an invalid name typed at the prompt", () => {
    const result = setup(["--interactive"], "Bad Name\n");
    expect(result.status).toBe(2);
    expect(result.err).toContain("lowercase letters, digits and single hyphens");
  });

  it("works with no node_modules and no installed dependency", () => {
    expect(existsSync(join(dir, "node_modules"))).toBe(false);
    expect(setup(["my-tool"]).status).toBe(0);
  });
});

/** Every file in the fixture after setup, as text, to compare two states. */
function snapshot(): Record<string, string> {
  return Object.fromEntries(
    [...Object.keys(FILES), "config/setup.json"]
      .filter((path) => existsSync(join(dir, path)))
      .map((path) => [path, read(path)]),
  );
}
