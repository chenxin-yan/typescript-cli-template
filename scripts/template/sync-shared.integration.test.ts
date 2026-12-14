import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  commitAll,
  createFixtureRepo,
  makeTempDir,
  redirectGithub,
  removeFixtures,
  writeFiles,
  type Files,
} from "./git-fixture.ts";

const syncScript = join(import.meta.dirname, "sync-shared.ts");
const checkScript = join(import.meta.dirname, "check-shared.ts");
const manifestPath = "scripts/template/shared-files.json";

const oldFiles: Files = {
  "mise.toml": '[tools]\nnode = "1"\n',
  "scripts/doctor": "#!/usr/bin/env bash\necho old\n",
  "docs/agents/delegation.md": "# Delegation\n",
  "docs/agents/old.md": "# Old\n",
};
const executable = ["scripts/doctor"];
const paths = ["mise.toml", "scripts/doctor", "docs/agents/"];

type Setup = { source: string; root: string; oldCommit: string };

/** A fixture web Template with one commit, and a working tree holding a clean copy of it. */
function setUp(options: { paths?: string[] } = {}): Setup {
  const { dir: source, commit: oldCommit } = createFixtureRepo(oldFiles, { executable });
  const root = makeTempDir();
  writeFiles(root, oldFiles, { executable });
  writeFiles(root, {
    [manifestPath]: JSON.stringify({
      repository: "example/web-template",
      commit: oldCommit,
      paths: options.paths ?? paths,
    }),
  });
  return { source, root, oldCommit };
}

/** Commits a change to the fixture web Template: edits, an added file, a removed file. */
function advanceSource(source: string): string {
  writeFiles(source, { "mise.toml": '[tools]\nnode = "2"\n', "docs/agents/new.md": "# New\n" });
  writeFiles(source, { "scripts/doctor": "#!/usr/bin/env bash\necho new\n" }, { executable });
  rmSync(join(source, "docs/agents/old.md"));
  return commitAll(source, "advance");
}

function run(script: string, args: string[], options: SpawnSyncOptions = {}) {
  const result = spawnSync("node", [script, ...args], { encoding: "utf8", ...options });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

function committedIn(root: string): string {
  const manifest: unknown = JSON.parse(readFileSync(join(root, manifestPath), "utf8"));
  return typeof manifest === "object" && manifest !== null && "commit" in manifest
    ? String(manifest.commit)
    : "";
}

afterEach(removeFixtures);

describe("sync-shared", () => {
  it("copies a new commit's Shared files, rewrites the manifest and leaves a tree check-shared accepts", () => {
    const { source, root } = setUp();
    const newCommit = advanceSource(source);

    const result = run(syncScript, ["--source", source, "--root", root, "--commit", newCommit]);

    expect(result.status).toBe(0);
    expect(result.stderr).toBe("");
    expect(readFileSync(join(root, "mise.toml"), "utf8")).toBe('[tools]\nnode = "2"\n');
    expect(readFileSync(join(root, "docs/agents/new.md"), "utf8")).toBe("# New\n");
    expect(existsSync(join(root, "docs/agents/old.md"))).toBe(false);
    expect(committedIn(root)).toBe(newCommit);
    expect(run(checkScript, ["--source", source, "--root", root]).status).toBe(0);
  });

  it("prints which files changed and not the ones that did not", () => {
    const { source, root } = setUp();
    const newCommit = advanceSource(source);

    const { stdout } = run(syncScript, ["--source", source, "--root", root, "--commit", newCommit]);

    expect(stdout).toMatch(/mise\.toml.*updated/);
    expect(stdout).toMatch(/docs\/agents\/new\.md.*added/);
    expect(stdout).toMatch(/docs\/agents\/old\.md.*removed/);
    expect(stdout).toContain("scripts/doctor");
    expect(stdout).not.toContain("delegation.md");
    expect(stdout).toContain(newCommit.slice(0, 7));
  });

  it("keeps the executable bit the source records", () => {
    const { source, root } = setUp();
    writeFiles(root, { "scripts/doctor": "stale\n" });
    const newCommit = advanceSource(source);

    run(syncScript, ["--source", source, "--root", root, "--commit", newCommit]);

    expect(statSync(join(root, "scripts/doctor")).mode & 0o111).not.toBe(0);
  });

  it("reports nothing changed when the tree already matches", () => {
    const { source, root, oldCommit } = setUp();
    const before = readFileSync(join(root, manifestPath), "utf8");

    const result = run(syncScript, ["--source", source, "--root", root, "--commit", oldCommit]);

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("already match");
    expect(readFileSync(join(root, manifestPath), "utf8")).toBe(before);
  });

  it("names a manifest path the source lacks and changes nothing", () => {
    const { source, root } = setUp({ paths: [...paths, "config/missing.json"] });
    const newCommit = advanceSource(source);
    const before = readFileSync(join(root, manifestPath), "utf8");

    const result = run(syncScript, ["--source", source, "--root", root, "--commit", newCommit]);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("config/missing.json");
    expect(readFileSync(join(root, "mise.toml"), "utf8")).toBe('[tools]\nnode = "1"\n');
    expect(existsSync(join(root, "docs/agents/new.md"))).toBe(false);
    expect(readFileSync(join(root, manifestPath), "utf8")).toBe(before);
  });

  it("fails with a message when the source lacks the commit", () => {
    const { source, root } = setUp();
    const result = run(syncScript, [
      "--source",
      source,
      "--root",
      root,
      "--commit",
      "f".repeat(40),
    ]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("commit");
  });

  it("takes uncommitted changes from a local checkout and records the checkout's HEAD", () => {
    const { source, root, oldCommit } = setUp();
    writeFiles(source, {
      "mise.toml": '[tools]\nnode = "3"\n',
      "docs/agents/draft.md": "# Draft\n",
    });

    const result = run(syncScript, ["--source", source, "--root", root]);

    expect(result.status).toBe(0);
    expect(readFileSync(join(root, "mise.toml"), "utf8")).toBe('[tools]\nnode = "3"\n');
    expect(existsSync(join(root, "docs/agents/draft.md"))).toBe(true);
    expect(committedIn(root)).toBe(oldCommit);
    expect(run(checkScript, ["--source", source, "--root", root, "--working-tree"]).status).toBe(0);
    expect(run(checkScript, ["--source", source, "--root", root]).status).toBe(1);
  });

  it("needs a commit when the source is GitHub, without reaching the network", () => {
    const { root } = setUp();
    const result = run(syncScript, ["--root", root]);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain("--commit");
  });

  it("removes a folder the sync empties when --root is relative", () => {
    const { dir: source, commit } = createFixtureRepo({ "docs/keep.md": "keep\n" });
    const root = makeTempDir();
    writeFiles(root, { "docs/keep.md": "keep\n", "docs/sub/gone.md": "gone\n" });
    writeFiles(root, {
      [manifestPath]: JSON.stringify({
        repository: "example/web-template",
        commit,
        paths: ["docs/"],
      }),
    });

    const result = run(syncScript, ["--source", source, "--root", `./${basename(root)}`], {
      cwd: dirname(root),
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("docs/sub/gone.md: removed");
    expect(existsSync(join(root, "docs/sub"))).toBe(false);
    expect(existsSync(join(root, "docs/keep.md"))).toBe(true);
  });

  it("removes the temporary directory of a GitHub source when it fails after opening it", () => {
    const { dir: source, commit } = createFixtureRepo(oldFiles, { executable });
    const root = makeTempDir();
    writeFiles(root, oldFiles, { executable });
    writeFiles(root, {
      [manifestPath]: JSON.stringify({
        repository: "example/web-template",
        commit,
        paths: ["mise.toml", "not-in-the-source.txt"],
      }),
    });
    const { env, tmp } = redirectGithub("example/web-template", source);

    const result = run(syncScript, ["--commit", commit, "--root", root], { env });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("not-in-the-source.txt");
    expect(readdirSync(tmp)).toEqual([]);
  });

  it("exits 2 on an unknown flag", () => {
    const result = run(syncScript, ["--bogus"]);
    expect(result.status).toBe(2);
  });
});
