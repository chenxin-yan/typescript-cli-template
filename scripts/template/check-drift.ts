// Template-only (setup removes the whole scripts/template/ folder): fails when a Shared file or a
// pinned version differs from the web Template's `main`. Run by Node with no installed
// dependencies: pnpm check:drift [--source <path to a local web Template checkout>] [--ref <branch>]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { compareSharedFiles } from "./compare.ts";
import { parseManifest } from "./manifest.ts";
import { openSource, type SourceLocation } from "./source.ts";
import { compareVersions, readVersions, type Versions } from "./versions.ts";

const manifestFile = "scripts/template/shared-files.json";

function fail(message: string, code: 1 | 2): never {
  process.stderr.write(`check-drift: ${message}\n`);
  process.exit(code);
}

let values;
try {
  ({ values } = parseArgs({
    options: {
      source: { type: "string" },
      root: { type: "string" },
      ref: { type: "string" },
    },
    strict: true,
  }));
} catch (error) {
  fail(error instanceof Error ? error.message : String(error), 2);
}

const root = values.root ?? join(import.meta.dirname, "..", "..");

function readText(path: string): string {
  try {
    return readFileSync(join(root, path), "utf8");
  } catch {
    return fail(`cannot read ${path} in ${root}`, 1);
  }
}

const parsed = parseManifest(readText(manifestFile));
if (!parsed.ok) {
  fail(`${manifestFile}: ${parsed.error}`, 1);
}
const { manifest } = parsed;

function versionsOf(label: string, packageJson: string, mise: string): Versions {
  const result = readVersions(packageJson, mise);
  if (!result.ok) {
    return fail(`${label}: ${result.error}`, 1);
  }
  return result.versions;
}

const location: SourceLocation =
  values.source === undefined
    ? { kind: "github", repository: manifest.repository }
    : { kind: "local", path: values.source };
const ref = values.ref ?? "main";
const opened = openSource(location, ref);
if (!opened.ok) {
  fail(opened.error, 1);
}
const { source } = opened;

let fileDifferences;
let versionDifferences;
try {
  fileDifferences = compareSharedFiles(root, manifest, source);
  const text = (path: string) => Buffer.from(source.read(path)).toString("utf8");
  versionDifferences = compareVersions(
    versionsOf("package.json", readText("package.json"), readText("mise.toml")),
    versionsOf("the web Template's package.json", text("package.json"), text("mise.toml")),
  );
} catch (error) {
  fail(
    `cannot read the web Template at ${ref}: ${error instanceof Error ? error.message : String(error)}`,
    1,
  );
} finally {
  source.close();
}

const short = source.commit.slice(0, 7);
const count = fileDifferences.length + versionDifferences.length;
if (count === 0) {
  process.stdout.write(`No drift from the web Template's ${ref} (${short}).\n`);
} else {
  for (const difference of fileDifferences) {
    process.stdout.write(`${difference.path}: ${difference.kind}\n`);
  }
  for (const difference of versionDifferences) {
    process.stdout.write(
      `${difference.name}: ${difference.here} here, ${difference.there} in the web Template\n`,
    );
  }
  fail(
    `${count} difference(s) from the web Template's ${ref} (${short}). Change the web Template first, then copy across.`,
    1,
  );
}
