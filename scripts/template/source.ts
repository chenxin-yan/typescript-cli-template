// Template-only: the web Template as a source of Shared files. It is either the public GitHub
// repository or a local checkout given by path; both are read through git at one commit, so the
// files seen are the commit's, never a working tree's uncommitted edits. A branch name (the drift
// check reads `main`) is resolved to its commit once, when the source is opened. The one exception
// is the working-tree kind, which reads a local checkout's files as they are on disk.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type SourceLocation =
  | { kind: "github"; repository: string }
  | { kind: "local"; path: string }
  /** A local checkout's files as they are on disk, uncommitted edits included; the commit is ignored. */
  | { kind: "working-tree"; path: string };

/** A file in a Shared-file listing: its path and whether its executable bit is set. */
export type SharedFile = { path: string; executable: boolean };

/** Whether a file mode has any executable bit. */
export function isExecutable(mode: number): boolean {
  return (mode & 0o111) !== 0;
}

export type Source = {
  /** The full commit the source was opened at, whether it was given as a commit or a branch name. */
  commit: string;
  /** Every file the commit holds at `entry`: the file itself, or all files under a `dir/` entry. */
  list(entry: string): SharedFile[];
  /** A file's bytes at the commit. */
  read(path: string): Uint8Array;
  /** Removes anything the source created on disk. */
  close(): void;
};

type OpenResult = { ok: true; source: Source } | { ok: false; message: string };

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
    commit,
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
): { ok: true; commit: string } | { ok: false; message: string } {
  try {
    const commit = git(path, ["rev-parse", "--verify", `${revision}^{commit}`]);
    return { ok: true, commit: commit.toString().trim() };
  } catch (error) {
    return { ok: false, message: `commit ${revision} is not in ${path}: ${failure(error)}` };
  }
}

function workingTreeSource(dir: string, commit: string): Source {
  return {
    commit,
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
        .map((path) => ({ path, executable: isExecutable(statSync(join(dir, path)).mode) }));
    },
    read(path) {
      return readFileSync(join(dir, path));
    },
    close() {},
  };
}

/**
 * Opens the web Template at `ref`, a commit or a branch name. A working-tree source ignores `ref`
 * and reports the checkout's `HEAD` as its commit. The only call here that can reach the network
 * is the GitHub one.
 */
export function openSource(location: SourceLocation, ref: string): OpenResult {
  if (location.kind === "working-tree") {
    const head = resolveLocalCommit(location.path, "HEAD");
    if (!head.ok) return head;
    return { ok: true, source: workingTreeSource(location.path, head.commit) };
  }
  if (location.kind === "local") {
    const resolved = resolveLocalCommit(location.path, ref);
    if (!resolved.ok) return resolved;
    return { ok: true, source: sourceOf(location.path, resolved.commit, () => {}) };
  }

  const dir = mkdtempSync(join(tmpdir(), "web-template-"));
  const close = () => rmSync(dir, { recursive: true, force: true });
  let commit;
  try {
    git(dir, ["init", "--quiet"]);
    git(dir, [
      "fetch",
      "--quiet",
      "--depth=1",
      `https://github.com/${location.repository}.git`,
      ref,
    ]);
    commit = git(dir, ["rev-parse", "--verify", "FETCH_HEAD^{commit}"]).toString().trim();
  } catch (error) {
    close();
    return {
      ok: false,
      message: `cannot fetch commit ${ref} from github.com/${location.repository}: ${failure(error)}`,
    };
  }
  return { ok: true, source: sourceOf(dir, commit, close) };
}
