// Template-only (setup removes the whole scripts/template/ folder): re-copies every Shared file in
// the manifest from the web Template and rewrites the manifest's commit. It writes files, so it is
// named apart from the checks, and `check` never runs it. Run by Node with no installed dependencies:
//   pnpm sync:shared --commit <full hash>                      from the public GitHub repository
//   pnpm sync:shared --source <path> [--commit <revision>]     from a local web Template checkout
// Without --commit a local source is read as it is on disk, uncommitted edits included, and the
// manifest records the checkout's HEAD: the commit the edit sits on, not a commit that holds it.
// Run `pnpm check:shared --source <path> --working-tree` to check against such a sync.
import {
  chmodSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { compareSharedFiles } from "./compare.ts";
import { parseManifest } from "./manifest.ts";
import { openSource, resolveLocalCommit, type SourceLocation } from "./source.ts";

const manifestFile = "scripts/template/shared-files.json";

function fail(message: string, code: 1 | 2): never {
  process.stderr.write(`sync-shared: ${message}\n`);
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      source: { type: "string" },
      root: { type: "string" },
      commit: { type: "string" },
    },
    strict: true,
  }));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error), 2);
}

if (values.source === undefined && values.commit === undefined) {
  fail("--commit <full hash> is required when the source is GitHub", 2);
}
if (values.source === undefined && !/^[0-9a-f]{40}$/.test(values.commit ?? "")) {
  fail("--commit must be a full 40-character hash when the source is GitHub", 2);
}

const root = values.root ?? join(import.meta.dirname, "..", "..");

let manifestText;
try {
  manifestText = readFileSync(join(root, manifestFile), "utf8");
} catch {
  fail(`cannot read ${manifestFile} in ${root}`, 1);
}
const parsed = parseManifest(manifestText);
if (!parsed.ok) {
  fail(`${manifestFile}: ${parsed.error}`, 1);
}
const { manifest } = parsed;

let location: SourceLocation;
let commit: string;
if (values.source === undefined) {
  location = { kind: "github", repository: manifest.repository };
  commit = values.commit ?? "";
} else {
  const resolved = resolveLocalCommit(values.source, values.commit ?? "HEAD");
  if (!resolved.ok) {
    fail(resolved.error, 1);
  }
  commit = resolved.commit;
  location = { kind: values.commit === undefined ? "working-tree" : "local", path: values.source };
}

const opened = openSource(location, commit);
if (!opened.ok) {
  fail(opened.error, 1);
}
const { source } = opened;

/** Removes `dir` and its parents while they are empty, never above the root. */
function removeEmptyFolders(dir: string): void {
  let current = dir;
  while (current.startsWith(`${root}/`) && readdirSync(current).length === 0) {
    rmdirSync(current);
    current = dirname(current);
  }
}

try {
  const missing = manifest.paths.filter((entry) => source.list(entry).length === 0);
  if (missing.length > 0) {
    fail(
      `not in the web Template at ${commit.slice(0, 7)}: ${missing.join(", ")}. Nothing was changed.`,
      1,
    );
  }

  const changes: string[] = [];
  for (const difference of compareSharedFiles(root, manifest, source)) {
    const target = join(root, difference.path);
    if (difference.kind === "missing in the source") {
      rmSync(target);
      removeEmptyFolders(dirname(target));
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

  if (commit !== manifest.commit) {
    writeFileSync(
      join(root, manifestFile),
      `${JSON.stringify({ ...manifest, commit }, null, 2)}\n`,
    );
    changes.push(`${manifestFile}: commit ${manifest.commit.slice(0, 7)} -> ${commit.slice(0, 7)}`);
  }

  if (changes.length === 0) {
    process.stdout.write(`Shared files already match the web Template at ${commit.slice(0, 7)}.\n`);
  } else {
    process.stdout.write(
      `${changes.join("\n")}\nSynced to the web Template at ${commit.slice(0, 7)}.\n`,
    );
  }
} finally {
  source.close();
}
