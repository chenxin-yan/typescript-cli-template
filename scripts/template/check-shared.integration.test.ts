import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createFixtureRepo,
  makeTempDir,
  removeFixtures,
  writeFiles,
  type Files,
} from "./git-fixture.ts";

const script = join(import.meta.dirname, "check-shared.ts");

const sharedFiles: Files = {
  "mise.toml": '[tools]\nnode = "1"\n',
  "scripts/doctor": "#!/usr/bin/env bash\necho ok\n",
  "docs/agents/delegation.md": "# Delegation\n",
  "docs/agents/domain.md": "# Domain\n",
};
const executable = ["scripts/doctor"];
const paths = ["mise.toml", "scripts/doctor", "docs/agents/"];

type Setup = { source: string; root: string; commit: string };

/** A fixture web Template and a working tree that holds a clean copy of its Shared files. */
function setUp(options: { paths?: string[]; treeFiles?: Files } = {}): Setup {
  const { dir: source, commit } = createFixtureRepo(sharedFiles, { executable });
  const root = makeTempDir();
  writeFiles(root, options.treeFiles ?? sharedFiles, { executable });
  writeFiles(root, {
    "scripts/template/shared-files.json": JSON.stringify({
      repository: "example/web-template",
      commit,
      paths: options.paths ?? paths,
    }),
  });
  return { source, root, commit };
}

function check(args: string[]) {
  const result = spawnSync("node", [script, ...args], { encoding: "utf8" });
  return { stdout: result.stdout, stderr: result.stderr, status: result.status };
}

afterEach(removeFixtures);

describe("check-shared", () => {
  it("passes on a clean copy", () => {
    const { source, root, commit } = setUp();
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(commit.slice(0, 7));
    expect(result.stderr).toBe("");
  });

  it("fails and names an edited Shared file", () => {
    const { source, root } = setUp();
    writeFiles(root, { "mise.toml": '[tools]\nnode = "2"\n' });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("mise.toml");
    expect(result.stdout).not.toContain("scripts/doctor");
  });

  it("fails and names a Shared file that lost its executable bit", () => {
    const { source, root } = setUp();
    writeFiles(root, { "scripts/doctor": sharedFiles["scripts/doctor"] ?? "" });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("scripts/doctor");
  });

  it("fails and names a file missing in the working tree", () => {
    const { source, root } = setUp();
    rmSync(join(root, "docs/agents/domain.md"));
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/docs\/agents\/domain\.md.*working tree/);
  });

  it("fails and names a file in the working tree that the source lacks", () => {
    const { source, root } = setUp();
    writeFiles(root, { "docs/agents/extra.md": "# Extra\n" });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/docs\/agents\/extra\.md.*source/);
  });

  it("fails and names a listed path the source lacks", () => {
    const { source, root } = setUp({ paths: [...paths, "config/missing.json"] });
    writeFiles(root, { "config/missing.json": "{}\n" });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/config\/missing\.json.*source/);
  });

  it("names every difference, not just the first", () => {
    const { source, root } = setUp();
    writeFiles(root, { "mise.toml": "changed\n", "docs/agents/domain.md": "changed\n" });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("mise.toml");
    expect(result.stdout).toContain("docs/agents/domain.md");
  });

  it("fails with a message when the source lacks the manifest's commit", () => {
    const { root } = setUp();
    const { dir: otherSource } = createFixtureRepo({ "README.md": "other\n" });
    const result = check(["--source", otherSource, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("commit");
  });

  it("fails with a message when the manifest is invalid", () => {
    const { source, root } = setUp();
    writeFiles(root, { "scripts/template/shared-files.json": "{}" });
    const result = check(["--source", source, "--root", root]);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("shared-files.json");
  });

  it("exits 2 on an unknown flag", () => {
    const result = check(["--bogus"]);
    expect(result.status).toBe(2);
    expect(result.stderr).not.toBe("");
  });
});
