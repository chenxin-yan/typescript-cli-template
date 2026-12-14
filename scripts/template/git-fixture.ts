// Template-only test helper: builds temporary directories and git repositories that stand in for
// the web Template, so no test reaches the network. The sync command's tests reuse it.
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export type Files = Record<string, string>;

type WriteOptions = { executable?: readonly string[] };

const created: string[] = [];

/** A new empty temporary directory, removed by `removeFixtures`. */
export function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "shared-files-test-"));
  created.push(dir);
  return dir;
}

export function removeFixtures(): void {
  for (const dir of created.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Writes each file under `dir`, creating folders as needed. */
export function writeFiles(dir: string, files: Files, options: WriteOptions = {}): void {
  for (const [path, content] of Object.entries(files)) {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
    chmodSync(target, options.executable?.includes(path) ? 0o755 : 0o644);
  }
}

function git(dir: string, args: string[]): string {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  ).trim();
}

type GithubRedirect = { env: NodeJS.ProcessEnv; tmp: string };

/**
 * An environment in which git reads `https://github.com/<repository>.git` from the fixture
 * repository at `dir`, so a GitHub source runs with no network. `tmp` is the empty temporary
 * directory the command is given (`TMPDIR`): what is left in it afterwards was leaked.
 */
export function redirectGithub(repository: string, dir: string): GithubRedirect {
  const tmp = makeTempDir();
  const env = {
    ...process.env,
    TMPDIR: tmp,
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: `url.file://${dir}.insteadOf`,
    GIT_CONFIG_VALUE_0: `https://github.com/${repository}.git`,
  };
  return { env, tmp };
}

type FixtureRepo = { dir: string; commit: string };

/** A temporary git repository with one commit holding `files`. */
export function createFixtureRepo(files: Files, options: WriteOptions = {}): FixtureRepo {
  const dir = makeTempDir();
  git(dir, ["init", "--quiet", "--initial-branch=main"]);
  writeFiles(dir, files, options);
  return { dir, commit: commitAll(dir, "fixture") };
}

/** Commits everything in the working tree of a fixture repository and returns the new commit. */
export function commitAll(dir: string, message: string): string {
  git(dir, ["add", "--all"]);
  git(dir, ["commit", "--quiet", "--allow-empty", "--message", message]);
  return git(dir, ["rev-parse", "HEAD"]);
}
