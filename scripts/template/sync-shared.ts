// Template-only (setup removes the whole scripts/template/ folder): re-copies every Shared file in
// the manifest from the web Template and rewrites the manifest's commit. It writes files, so it is
// named apart from the checks, and `check` never runs it. Run by Node with no installed dependencies:
//   pnpm sync:shared --commit <full hash>                      from the public GitHub repository
//   pnpm sync:shared --source <path> [--commit <revision>]     from a local web Template checkout
// Without --commit a local source is read as it is on disk, uncommitted edits included, and the
// manifest records the checkout's HEAD: the commit the edit sits on, not a commit that holds it.
// Run `pnpm check:shared --source <path> --working-tree` to check against such a sync.
import { chmodSync, mkdirSync, readdirSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { compareSharedFiles } from "./compare.ts";
import {
  failure,
  type Failure,
  MANIFEST_FILE,
  parseFlags,
  readManifest,
  report,
  resolveRoot,
  type Status,
} from "./cli.ts";
import { COMMIT_HASH, type Manifest } from "./manifest.ts";
import { openSource, resolveLocalCommit, type Source, type SourceLocation } from "./source.ts";

const NAME = "sync-shared";

/** Removes `dir` and its parents while they are empty, never above the root. */
function removeEmptyFolders(root: string, dir: string): void {
  let current = dir;
  while (current.startsWith(`${root}/`) && readdirSync(current).length === 0) {
    rmdirSync(current);
    current = dirname(current);
  }
}

type Values = { source?: string | undefined; commit?: string | undefined };
type Located = { ok: true; location: SourceLocation; commit: string } | Failure;

/** Where the Shared files come from, and the commit the manifest will record. */
function locate(values: Values, repository: string): Located {
  if (values.source === undefined) {
    return { ok: true, location: { kind: "github", repository }, commit: values.commit ?? "" };
  }
  const resolved = resolveLocalCommit(values.source, values.commit ?? "HEAD");
  if (!resolved.ok) return failure(1, resolved.message);
  return {
    ok: true,
    location: {
      kind: values.commit === undefined ? "working-tree" : "local",
      path: values.source,
    },
    commit: resolved.commit,
  };
}

/** Copies, adds and removes files so the tree matches `source`; returns one line per change. */
function applyChanges(root: string, manifest: Manifest, source: Source): string[] {
  const changes: string[] = [];
  for (const difference of compareSharedFiles(root, manifest, source)) {
    const target = join(root, difference.path);
    if (difference.kind === "missing in the source") {
      rmSync(target);
      removeEmptyFolders(root, dirname(target));
      changes.push(`${difference.path}: removed`);
    } else {
      const file = source
        .list(difference.path)
        .find((candidate) => candidate.path === difference.path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, source.read(difference.path));
      chmodSync(target, file?.executable === true ? 0o755 : 0o644);
      changes.push(`${difference.path}: ${difference.kind === "differs" ? "updated" : "added"}`);
    }
  }
  return changes;
}

function run(): Status {
  const flags = parseFlags({
    source: { type: "string" },
    root: { type: "string" },
    commit: { type: "string" },
  });
  if (!flags.ok) return report(NAME, flags);
  const { values } = flags;

  if (values.source === undefined && values.commit === undefined) {
    return report(NAME, failure(2, "--commit <full hash> is required when the source is GitHub"));
  }
  if (values.source === undefined && !COMMIT_HASH.test(values.commit ?? "")) {
    return report(
      NAME,
      failure(2, "--commit must be a full 40-character hash when the source is GitHub"),
    );
  }

  const root = resolveRoot(values.root);
  const read = readManifest(root, 1);
  if (!read.ok) return report(NAME, read);
  const { manifest } = read;

  const located = locate(values, manifest.repository);
  if (!located.ok) return report(NAME, located);
  const { commit } = located;
  const opened = openSource(located.location, commit);
  if (!opened.ok) return report(NAME, failure(1, opened.message));
  const { source } = opened;
  const short = commit.slice(0, 7);

  try {
    const missing = manifest.paths.filter((entry) => source.list(entry).length === 0);
    if (missing.length > 0) {
      return report(
        NAME,
        failure(
          1,
          `not in the web Template at ${short}: ${missing.join(", ")}. Nothing was changed.`,
        ),
      );
    }

    const changes = applyChanges(root, manifest, source);
    if (commit !== manifest.commit) {
      const next = `${JSON.stringify({ ...manifest, commit }, null, 2)}\n`;
      writeFileSync(join(root, MANIFEST_FILE), next);
      changes.push(`${MANIFEST_FILE}: commit ${manifest.commit.slice(0, 7)} -> ${short}`);
    }

    process.stdout.write(
      changes.length === 0
        ? `Shared files already match the web Template at ${short}.\n`
        : `${changes.join("\n")}\nSynced to the web Template at ${short}.\n`,
    );
    return 0;
  } finally {
    source.close();
  }
}

process.exitCode = run();
