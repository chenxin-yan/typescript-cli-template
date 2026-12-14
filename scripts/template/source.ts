// Template-only: the web Template as a source of Shared files. It is either the public GitHub
// repository or a local checkout given by path; both are read through git at one commit, so the
// files seen are the commit's, never a working tree's uncommitted edits. A branch name (the drift
// check reads `main`) is resolved to its commit once, when the source is opened.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export type SourceLocation =
  | { kind: "github"; repository: string }
  | { kind: "local"; path: string };

type SourceFile = { path: string; executable: boolean };

export type Source = {
  /** The full commit the source was opened at, whether it was given as a commit or a branch name. */
  commit: string;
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

/** Opens the web Template at `ref`, a commit or a branch name. The only call here that can reach the network is the GitHub one. */
export function openSource(location: SourceLocation, ref: string): OpenResult {
  if (location.kind === "local") {
    let commit;
    try {
      commit = git(location.path, ["rev-parse", "--verify", `${ref}^{commit}`])
        .toString()
        .trim();
    } catch (error) {
      return {
        ok: false,
        error: `commit ${ref} is not in ${location.path}: ${failure(error)}`,
      };
    }
    return { ok: true, source: sourceOf(location.path, commit, () => {}) };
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
      error: `cannot fetch commit ${ref} from github.com/${location.repository}: ${failure(error)}`,
    };
  }
  return { ok: true, source: sourceOf(dir, commit, close) };
}
