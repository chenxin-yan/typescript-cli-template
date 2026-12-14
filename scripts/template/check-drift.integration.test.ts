import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFixtureRepo,
  makeTempDir,
  redirectGithub,
  removeFixtures,
  writeFiles,
  type Files,
} from "./git-fixture.ts";

const script = join(import.meta.dirname, "check-drift.ts");

function packageJson(dependencies: Record<string, string>, node = "26.13.1"): string {
  return JSON.stringify({
    engines: { node },
    packageManager: "pnpm@12.23.0",
    dependencies,
  });
}

const mise = '[tools]\nnode = "26.13.1"\npnpm = "12.23.0"\n';

const webFiles: Files = {
  "mise.toml": mise,
  "docs/agents/domain.md": "# Domain\n",
  "package.json": packageJson({ zod: "4.6.7", next: "16.0.0" }),
};

const manifest = JSON.stringify({
  repository: "example/web-template",
  commit: "0".repeat(40),
  paths: ["mise.toml", "docs/agents/"],
});

type Setup = { source: string; root: string };

/** A fixture web Template on `main` and a working tree that is a clean copy of its Shared files. */
function setUp(treeFiles: Files = {}): Setup {
  const { dir: source } = createFixtureRepo(webFiles);
  const root = makeTempDir();
  writeFiles(root, {
    "mise.toml": mise,
    "docs/agents/domain.md": "# Domain\n",
    "package.json": packageJson({ zod: "4.6.7", crust: "0.8.0" }),
    "scripts/template/shared-files.json": manifest,
    ...treeFiles,
  });
  return { source, root };
}

function drift(args: string[], env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync("node", [script, ...args], { encoding: "utf8", env });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

afterEach(removeFixtures);

describe("check-drift", () => {
  it("passes when files and versions agree, ignoring a dependency only one side has", () => {
    const { source, root } = setUp();
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("No drift");
    expect(result.stderr).toBe("");
  });

  it("compares with the source's main, not the manifest's commit", () => {
    // The manifest's commit does not exist in the fixture; the check still passes.
    const { source, root } = setUp();
    expect(drift(["--source", source, "--root", root]).status).toBe(0);
  });

  it("fails and names a Shared file that differs", () => {
    const { source, root } = setUp({ "docs/agents/domain.md": "# Changed\n" });
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("docs/agents/domain.md: differs");
    expect(result.stdout).not.toContain("mise.toml");
  });

  it("fails and names a dependency pinned to different versions, with both", () => {
    const { source, root } = setUp({
      "package.json": packageJson({ zod: "4.6.6", crust: "0.8.0" }),
    });
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("zod");
    expect(result.stdout).toContain("4.6.6");
    expect(result.stdout).toContain("4.6.7");
    expect(result.stdout).not.toContain("crust");
    expect(result.stdout).not.toContain("next");
  });

  it("fails and names a differing Node pin", () => {
    const { source, root } = setUp({
      "package.json": packageJson({ zod: "4.6.7" }, "26.14.0"),
    });
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("engines.node");
    expect(result.stdout).toContain("26.14.0");
    expect(result.stdout).toContain("26.13.1");
  });

  it("names every difference, files and versions together", () => {
    const { source, root } = setUp({
      "mise.toml": '[tools]\nnode = "26.14.0"\npnpm = "12.23.0"\n',
      "package.json": packageJson({ zod: "4.6.6" }),
    });
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("mise.toml: differs");
    expect(result.stdout).toContain("mise.toml node");
    expect(result.stdout).toContain("zod");
  });

  it("exits 3, not the drift code, when the source has no main", () => {
    const { root } = setUp();
    const { dir: otherSource } = createFixtureRepo({ "README.md": "other\n" });
    const result = drift(["--source", otherSource, "--root", root, "--ref", "nope"]);
    expect(result.status).toBe(3);
    expect(result.stderr).toContain("nope");
  });

  it("exits 3 when the manifest is invalid", () => {
    const { source, root } = setUp({ "scripts/template/shared-files.json": "{}" });
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(3);
    expect(result.stderr).toContain("shared-files.json");
  });

  it("exits 3 when the web Template has no package.json to compare", () => {
    const { dir: source } = createFixtureRepo({ ...webFiles, "package.json": "not json" });
    const { root } = setUp();
    const result = drift(["--source", source, "--root", root]);
    expect(result.status).toBe(3);
    expect(result.stderr).toContain("package.json");
  });

  it("removes the temporary directory of a GitHub source whether it finds drift or not", () => {
    const { dir: source } = createFixtureRepo(webFiles);
    const clean = setUp();
    const drifted = setUp({ "docs/agents/domain.md": "# Changed\n" });
    const broken = setUp({ "package.json": "not json" });
    const cases = [
      { root: clean.root, status: 0 },
      { root: drifted.root, status: 1 },
      { root: broken.root, status: 3 },
    ];
    for (const { root, status } of cases) {
      const { env, tmp } = redirectGithub("example/web-template", source);
      expect(drift(["--root", root], env).status).toBe(status);
      expect(readdirSync(tmp)).toEqual([]);
    }
  });

  it("exits 2 on an unknown flag", () => {
    const result = drift(["--bogus"]);
    expect(result.status).toBe(2);
    expect(result.stderr).not.toBe("");
  });
});
