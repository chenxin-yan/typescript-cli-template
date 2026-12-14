// Template-only (setup removes the whole scripts/template/ folder): fails when a Shared file in the
// working tree differs from the web Template at the manifest's commit. Run by Node with no
// installed dependencies: pnpm check:shared [--source <path to a local web Template checkout>]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { compareSharedFiles } from "./compare.ts";
import { parseManifest } from "./manifest.ts";
import { openSource, type SourceLocation } from "./source.ts";

const manifestFile = "scripts/template/shared-files.json";

function fail(message: string, code: 1 | 2): never {
  process.stderr.write(`check-shared: ${message}\n`);
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      source: { type: "string" },
      root: { type: "string" },
      "working-tree": { type: "boolean" },
    },
    strict: true,
  }));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error), 2);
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

if (values["working-tree"] === true && values.source === undefined) {
  fail("--working-tree needs --source <path>", 2);
}
let location: SourceLocation = { kind: "github", repository: manifest.repository };
if (values.source !== undefined) {
  location = {
    kind: values["working-tree"] === true ? "working-tree" : "local",
    path: values.source,
  };
}
const opened = openSource(location, manifest.commit);
if (!opened.ok) {
  fail(opened.error, 1);
}

const short = manifest.commit.slice(0, 7);
let differences;
try {
  differences = compareSharedFiles(root, manifest, opened.source);
} finally {
  opened.source.close();
}

if (differences.length === 0) {
  process.stdout.write(`Shared files match the web Template at ${short}.\n`);
} else {
  for (const difference of differences) {
    process.stdout.write(`${difference.path}: ${difference.kind}\n`);
  }
  fail(
    `${differences.length} Shared file(s) differ from the web Template at ${short}. Change a Shared file in the web Template first, then copy it again.`,
    1,
  );
}
