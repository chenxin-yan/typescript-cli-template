// The setup suite: exports HEAD into a disposable folder outside the repo, runs setup there with no
// node_modules, installs with a frozen lockfile and runs the generated CLI App's own
// `pnpm check:full` and its renamed command. Slow and Template-only, so it runs through
// `pnpm test:setup` and its own CI job, never `check` or `check:full`. It tests HEAD: commit first.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, relative } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { mayNameTemplate, TEMPLATE_NAME } from "./setup.ts";

const NAME = "setup-suite-tool";

// What a set-up App must not mention: the Template-only machinery that setup removed.
const REMOVED_MACHINERY =
  /check:shared|sync:shared|check:drift|test:setup|scripts\/template|shared-files|drift\.yml|\.setup\.test|template-only|check-shared|sync-shared|check-drift|git-fixture|Shared files?\b|manifest/i;
// The setup command's source and the guard stay in every App and name what setup removes. Their
// tests do not: setup removes the setup command's own tests, so nothing else is exempt.
const SETUP_FILES = new Set([
  "scripts/init-project.ts",
  "scripts/setup.ts",
  "scripts/check-template-name.ts",
]);
// What an App's README and AGENTS must not say: that it came from a template, or from which one.
const TEMPLATE_LINK = /typescript-app-template|template repository|CLI Template|web Template/i;
const SKIPPED_FOLDERS = new Set(["node_modules"]);

const repoRoot = process.cwd();
const folders: string[] = [];
afterAll(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

/** Runs a command outside Vitest's environment and returns its exit status and output. */
function run(command: string, args: string[], cwd: string, input?: string) {
  // The copy runs outside Vitest: drop its variables so the App's own scripts see a normal shell.
  const unset = ["NODE_ENV", "VITEST", "VITEST_POOL_ID", "VITEST_WORKER_ID"].flatMap((key) => [
    "-u",
    key,
  ]);
  const result = spawnSync("env", [...unset, "CI=true", command, ...args], {
    cwd,
    ...(input === undefined ? {} : { input }),
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return { status: result.status, out: result.stdout, err: result.stderr };
}

/** Runs a command and throws with its full output when it fails, so the suite shows why. */
function step(command: string, args: string[], cwd: string, input?: string): string {
  const result = run(command, args, cwd, input);
  if (result.status !== 0) {
    throw new Error(
      `\`${command} ${args.join(" ")}\` failed (${result.status}) in ${cwd}:\n${result.out}${result.err}`,
    );
  }
  return result.out;
}

/** Exports HEAD (committed files only) into a new folder under the system temp folder. */
function exportHead(): string {
  const folder = mkdtempSync(join(tmpdir(), "setup-suite-"));
  folders.push(folder);
  const archive = join(folder, "head.tar");
  step("git", ["archive", "--format=tar", "--output", archive, "HEAD"], repoRoot);
  const app = join(folder, "app");
  mkdirSync(app);
  step("tar", ["-xf", archive, "-C", app], folder);
  return app;
}

/** Every file under `root` mapped to its text, so two Apps compare equal only when identical. */
function treeOf(root: string): Record<string, string> {
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .filter((file) => !file.split("/").some((part) => SKIPPED_FOLDERS.has(part)));
  return Object.fromEntries(
    files.toSorted().map((file) => [file, readFileSync(join(root, file), "utf8")]),
  );
}

/** Each line of the given files (all files when none are given) that matches, as `file:line: text`. */
function linesMatching(
  root: string,
  pattern: RegExp,
  keep: (file: string, line: string) => boolean,
  only?: readonly string[],
): string[] {
  return Object.entries(treeOf(root))
    .filter(([file]) => only === undefined || only.includes(file))
    .flatMap(([file, text]) =>
      text
        .split("\n")
        .flatMap((line, index) =>
          pattern.test(line) && !keep(file, line) ? [`${file}:${index + 1}: ${line.trim()}`] : [],
        ),
    );
}

/** The guard runs against tracked files, so give the copy a throwaway git repository. */
function runGuard(app: string) {
  step("git", ["init", "--quiet"], app);
  step("git", ["add", "-A"], app);
  const result = run("node", ["scripts/check-template-name.ts"], app);
  rmSync(join(app, ".git"), { recursive: true, force: true });
  return result;
}

const packageJson = z.object({
  name: z.string(),
  bin: z.record(z.string(), z.string()),
  scripts: z.record(z.string(), z.string()),
});

describe("setup on a fresh copy of HEAD", () => {
  it("sets up a CLI App that passes its own check:full and runs under its new name", () => {
    const app = exportHead();
    expect(existsSync(join(app, "node_modules"))).toBe(false);

    // Before setup the guard sees the Template's name.
    expect(runGuard(app).status).toBe(1);

    const output = step("node", ["scripts/init-project.ts", NAME], app);
    expect(output).toContain(
      `package.json:2\n  - "name": "${TEMPLATE_NAME}",\n  + "name": "${NAME}",`,
    );
    expect(output).toContain(`  + "${NAME}": "src/cli.ts"`);
    expect(output).toContain(`README.md:1\n  - # ${TEMPLATE_NAME}\n  + # ${NAME}`);
    expect(output).toContain(`AGENTS.md:1\n  - # ${TEMPLATE_NAME}\n  + # ${NAME}`);

    const pkg = packageJson.parse(JSON.parse(readFileSync(join(app, "package.json"), "utf8")));
    expect(pkg.name).toBe(NAME);
    expect(pkg.bin).toEqual({ [NAME]: "src/cli.ts" });
    expect(readFileSync(join(app, "README.md"), "utf8")).toMatch(new RegExp(`^# ${NAME}\n`));
    expect(readFileSync(join(app, "AGENTS.md"), "utf8")).toMatch(new RegExp(`^# ${NAME}\n`));
    expect(JSON.parse(readFileSync(join(app, "config/setup.json"), "utf8"))).toEqual({
      name: NAME,
    });

    // The Template-only machinery is gone, and nothing left refers to it.
    for (const path of [
      "scripts/template",
      ".github/workflows/drift.yml",
      "scripts/fresh-copy.setup.test.ts",
      "scripts/setup.test.ts",
      "scripts/init-project.integration.test.ts",
    ]) {
      expect(existsSync(join(app, path))).toBe(false);
    }
    for (const script of ["check:shared", "sync:shared", "check:drift", "test:setup"]) {
      expect(pkg.scripts).not.toHaveProperty(script);
    }
    expect(linesMatching(app, REMOVED_MACHINERY, (file) => SETUP_FILES.has(file))).toEqual([]);
    expect(readFileSync(join(app, "vitest.config.ts"), "utf8")).not.toContain("setup");
    const ci = readFileSync(join(app, ".github/workflows/ci.yml"), "utf8");
    expect(ci).not.toMatch(/\n {2}setup:/);
    expect(ci).not.toMatch(/\n {2}shared:/);

    // The README and AGENTS.md describe a CLI App, with no link back to a template.
    expect(linesMatching(app, TEMPLATE_LINK, () => false, ["README.md", "AGENTS.md"])).toEqual([]);
    for (const file of ["README.md", "AGENTS.md"]) {
      expect(readFileSync(join(app, file), "utf8")).toContain(
        "A command-line tool written in TypeScript",
      );
    }

    // Nothing but the exempt files and lines names the Template, and the guard agrees.
    expect(
      linesMatching(app, new RegExp(TEMPLATE_NAME), (file, line) => mayNameTemplate(file, line)),
    ).toEqual([]);
    expect(runGuard(app).status).toBe(0);

    // A repeat with the same name changes nothing; a different name is an error.
    const before = treeOf(app);
    const repeat = run("node", ["scripts/init-project.ts", NAME], app);
    expect(repeat.status).toBe(0);
    expect(repeat.out).toContain("Already set up");
    expect(treeOf(app)).toEqual(before);
    const other = run("node", ["scripts/init-project.ts", "other-name"], app);
    expect(other.status).toBe(1);
    expect(other.err).toContain(`already set up as "${NAME}"`);
    expect(treeOf(app)).toEqual(before);

    step("pnpm", ["install", "--frozen-lockfile"], app);
    step("pnpm", ["check:full"], app);

    // The renamed command runs from where install:bin links it, under its new name.
    const binDir = join(dirname(app), "bin");
    step("pnpm", ["install:bin", "--dir", binDir], app);
    const nodeDir = dirname(process.execPath);
    const command = join(binDir, NAME);
    expect(statSync(command).isFile() || existsSync(command)).toBe(true);
    const pathed = (args: string[]) =>
      run(
        "env",
        [`PATH=${nodeDir}${delimiter}${process.env["PATH"] ?? ""}`, command, ...args],
        app,
      );
    expect(pathed(["slug", "make", "Hello, World!"]).out).toBe("hello-world\n");
    expect(pathed(["--version"]).out).toContain(NAME);
    expect(pathed(["--help"]).out).toContain(NAME);
  });

  it("gives the same App when the name is typed at the prompt", () => {
    const byFlag = exportHead();
    step("node", ["scripts/init-project.ts", NAME], byFlag);
    const byPrompt = exportHead();
    step("node", ["scripts/init-project.ts", "--interactive"], byPrompt, `${NAME}\n`);
    expect(treeOf(byPrompt)).toEqual(treeOf(byFlag));
  });
});
