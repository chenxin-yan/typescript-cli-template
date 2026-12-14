// Template-only: the web Template as a source of Shared files. It is either the public GitHub
// repository or a local checkout given by path; both are read through git at one commit, so the
// files seen are the commit's, never a working tree's uncommitted edits. The one exception is the
// working-tree kind, which reads a local checkout's files as they are on disk.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type SourceLocation =
  | { kind: "github"; repository: string }
  | { kind: "local"; path: string }
  /** A local checkout's files as they are on disk, uncommitted edits included; the commit is ignored. */
  | { kind: "working-tree"; path: string };

type SourceFile = { path: string; executable: boolean };

export type Source = {
  /** Every file the commit holds at `entry`: the file itself, or all files under a `dir/` entry. */
  list(entry: string): SourceFile[];
  /** A file's bytes at the commit. */
  read(path: string): Uint8Array;
  /** Removes anything the source created on disk. */
  close(): void;
};

type OpenResult = { ok: true; source: Source } | { ok: false; error: string };

function git(dir: string, args: string[]): Buffer {
  return execFileSync("git", ["-C", dir, ...args], {
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}

function failure(error: unknown): string {
  if (error instanceof Error && "stderr" in error && error.stderr instanceof Buffer) {
    return error.stderr.toString().trim();
  }
  return error instanceof Error ? error.message : String(error);
}

function sourceOf(dir: string, commit: string, close: () => void): Source {
  return {
    list(entry) {
      const output = git(dir, ["ls-tree", "-r", "-z", commit, "--", entry]).toString();
      return output
        .split("\0")
        .filter((line) => line !== "")
        .map((line) => {
          const tab = line.indexOf("\t");
          return { path: line.slice(tab + 1), executable: line.startsWith("100755") };
        });
    },
    read(path) {
      return git(dir, ["cat-file", "blob", `${commit}:${path}`]);
    },
    close,
  };
}

/** The full commit `revision` names in the local checkout at `path`. */
export function resolveLocalCommit(
  path: string,
  revision: string,
): { ok: true; commit: string } | { ok: false; error: string } {
  try {
    const commit = git(path, ["rev-parse", "--verify", `${revision}^{commit}`]);
    return { ok: true, commit: commit.toString().trim() };
  } catch (error) {
    return { ok: false, error: `commit ${revision} is not in ${path}: ${failure(error)}` };
  }
}

function workingTreeSource(dir: string): Source {
  return {
    list(entry) {
      const output = git(dir, [
        "ls-files",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
        "--",
        entry,
      ]).toString();
      return [...new Set(output.split("\0").filter((line) => line !== ""))]
        .filter((path) => existsSync(join(dir, path)))
        .map((path) => ({ path, executable: (statSync(join(dir, path)).mode & 0o111) !== 0 }));
    },
    read(path) {
      return readFileSync(join(dir, path));
    },
    close() {},
  };
}

/** Opens the web Template at `commit`. The only call here that can reach the network is the GitHub one. */
export function openSource(location: SourceLocation, commit: string): OpenResult {
  if (location.kind === "working-tree") {
    return { ok: true, source: workingTreeSource(location.path) };
  }
  if (location.kind === "local") {
    try {
      git(location.path, ["cat-file", "-e", `${commit}^{commit}`]);
    } catch (error) {
      return {
        ok: false,
        error: `commit ${commit} is not in ${location.path}: ${failure(error)}`,
      };
    }
    return { ok: true, source: sourceOf(location.path, commit, () => {}) };
  }

  const dir = mkdtempSync(join(tmpdir(), "web-template-"));
  const close = () => rmSync(dir, { recursive: true, force: true });
  try {
    git(dir, ["init", "--quiet"]);
    git(dir, [
      "fetch",
      "--quiet",
      "--depth=1",
      `https://github.com/${location.repository}.git`,
      commit,
    ]);
  } catch (error) {
    close();
    return {
      ok: false,
      error: `cannot fetch commit ${commit} from github.com/${location.repository}: ${failure(error)}`,
    };
  }
  return { ok: true, source: sourceOf(dir, commit, close) };
}
