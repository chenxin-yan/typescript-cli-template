import { spawn } from "node:child_process";
import { lstat, mkdtemp, readFile, readlink, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { runCli } from "../src/lib/testing/run-cli.ts";

type Run = { stdout: string; stderr: string; exitCode: number | null };

const root = resolve(import.meta.dirname, "..");
const entry = join(root, "src", "cli.ts");
const packageJson = z
  .object({ bin: z.record(z.string(), z.string()) })
  .parse(JSON.parse(await readFile(join(root, "package.json"), "utf8")));
const [commandName] = Object.keys(packageJson.bin);
if (commandName === undefined) {
  throw new Error("package.json has no bin entry");
}

// The Node that runs the tests goes first on PATH, so the entry's `#!` line finds the pinned Node.
const env = { PATH: `${dirname(process.execPath)}${delimiter}${process.env["PATH"] ?? ""}` };

function run(command: string, args: ReadonlyArray<string>, cwd: string): Promise<Run> {
  return new Promise((settle, fail) => {
    const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (stderr += chunk));
    child.on("error", fail);
    child.on("close", (exitCode) => {
      settle({ stdout, stderr, exitCode });
    });
  });
}

const script = (name: string, args: ReadonlyArray<string>, cwd: string) =>
  run(process.execPath, [join(root, "scripts", name), ...args], cwd);

let dir: string;
let link: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "bin-link-"));
  link = join(dir, commandName);
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("install-bin", () => {
  it("links the command named in bin to the entry under the given directory", async () => {
    const result = await script("install-bin.ts", ["--dir", dir], tmpdir());

    expect(result).toMatchObject({ stderr: "", exitCode: 0 });
    expect(result.stdout).toContain(link);
    expect(await readlink(link)).toBe(entry);
  });

  it("creates the target directory when it does not exist", async () => {
    const nested = join(dir, "a", "b");

    const result = await script("install-bin.ts", ["--dir", nested], tmpdir());

    expect(result.exitCode).toBe(0);
    expect(await readlink(join(nested, commandName))).toBe(entry);
  });

  it("gives the same output and exit codes from another directory as the entry in place", async () => {
    await script("install-bin.ts", ["--dir", dir], tmpdir());
    const elsewhere = await mkdtemp(join(tmpdir(), "bin-link-cwd-"));
    try {
      for (const args of [["slug", "make", "Hello, World!"], ["--version"], ["--help"], ["nope"]]) {
        const linked = await run(link, args, elsewhere);
        expect(linked).toEqual(await runCli(args));
      }
      expect((await run(link, ["nope"], elsewhere)).exitCode).toBe(2);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });

  it("says so and changes nothing when run twice", async () => {
    await script("install-bin.ts", ["--dir", dir], tmpdir());

    const again = await script("install-bin.ts", ["--dir", dir], tmpdir());

    expect(again).toMatchObject({ stderr: "", exitCode: 0 });
    expect(again.stdout).toContain("already installed");
    expect(await readlink(link)).toBe(entry);
  });

  it("refuses to replace a file it did not create", async () => {
    await writeFile(link, "mine");

    const result = await script("install-bin.ts", ["--dir", dir], tmpdir());

    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain(link);
    expect(await readFile(link, "utf8")).toBe("mine");
  });

  it("is a usage error for an unknown option", async () => {
    const result = await script("install-bin.ts", ["--nope"], tmpdir());

    expect(result.exitCode).toBe(2);
    expect(result.stderr).not.toBe("");
  });
});

describe("uninstall-bin", () => {
  it("removes the symlink it created", async () => {
    await script("install-bin.ts", ["--dir", dir], tmpdir());

    const result = await script("uninstall-bin.ts", ["--dir", dir], tmpdir());

    expect(result).toMatchObject({ stderr: "", exitCode: 0 });
    expect(result.stdout).toContain("removed");
    await expect(lstat(link)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("says so and succeeds when nothing is installed", async () => {
    const result = await script("uninstall-bin.ts", ["--dir", dir], tmpdir());

    expect(result).toMatchObject({ stderr: "", exitCode: 0 });
    expect(result.stdout).toContain("not installed");
  });

  it("does not remove a regular file", async () => {
    await writeFile(link, "mine");

    const result = await script("uninstall-bin.ts", ["--dir", dir], tmpdir());

    expect(result.exitCode).toBe(1);
    expect(await readFile(link, "utf8")).toBe("mine");
  });

  it("does not remove a symlink that points elsewhere", async () => {
    await symlink("/usr/bin/env", link);

    const result = await script("uninstall-bin.ts", ["--dir", dir], tmpdir());

    expect(result.exitCode).toBe(1);
    expect(await readlink(link)).toBe("/usr/bin/env");
  });
});
