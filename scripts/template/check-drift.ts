// Template-only (setup removes the whole scripts/template/ folder): fails when a Shared file or a
// pinned version differs from the web Template's `main`. Run by Node with no installed
// dependencies: pnpm check:drift [--source <path to a local web Template checkout>] [--ref <branch>]
// Exit codes: 0 no drift, 1 drift found, 2 usage error, 3 the comparison could not be made (the
// manifest or a package.json cannot be read, or the web Template cannot be fetched). The scheduled
// workflow opens its issue on 1 only.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { compareSharedFiles } from "./compare.ts";
import {
  failure,
  parseFlags,
  readManifest,
  report,
  resolveRoot,
  type Failure,
  type Status,
} from "./cli.ts";
import { openSource, type SourceLocation } from "./source.ts";
import { compareVersions, readVersions, type Versions } from "./versions.ts";

const NAME = "check-drift";
// The comparison could not be made, as opposed to code 1, which means it found drift.
const COULD_NOT_COMPARE = 3;

type Read<T> = { ok: true; value: T } | Failure;

function readText(root: string, path: string): Read<string> {
  try {
    return { ok: true, value: readFileSync(join(root, path), "utf8") };
  } catch {
    return failure(COULD_NOT_COMPARE, `cannot read ${path} in ${root}`);
  }
}

function versionsOf(label: string, packageJson: string, mise: string): Read<Versions> {
  const result = readVersions(packageJson, mise);
  return result.ok
    ? { ok: true, value: result.versions }
    : failure(COULD_NOT_COMPARE, `${label}: ${result.message}`);
}

function run(): Status {
  const flags = parseFlags({
    source: { type: "string" },
    root: { type: "string" },
    ref: { type: "string" },
  });
  if (!flags.ok) return report(NAME, flags);
  const { values } = flags;

  const root = resolveRoot(values.root);
  const read = readManifest(root, COULD_NOT_COMPARE);
  if (!read.ok) return report(NAME, read);
  const { manifest } = read;
  const packageJson = readText(root, "package.json");
  if (!packageJson.ok) return report(NAME, packageJson);
  const mise = readText(root, "mise.toml");
  if (!mise.ok) return report(NAME, mise);
  const here = versionsOf("package.json", packageJson.value, mise.value);
  if (!here.ok) return report(NAME, here);

  const location: SourceLocation =
    values.source === undefined
      ? { kind: "github", repository: manifest.repository }
      : { kind: "local", path: values.source };
  const ref = values.ref ?? "main";
  const opened = openSource(location, ref);
  if (!opened.ok) return report(NAME, failure(COULD_NOT_COMPARE, opened.message));
  const { source } = opened;

  let fileDifferences;
  let versionDifferences;
  try {
    fileDifferences = compareSharedFiles(root, manifest, source);
    const text = (path: string) => Buffer.from(source.read(path)).toString("utf8");
    const there = versionsOf(
      "the web Template's package.json",
      text("package.json"),
      text("mise.toml"),
    );
    if (!there.ok) return report(NAME, there);
    versionDifferences = compareVersions(here.value, there.value);
  } catch (error) {
    return report(
      NAME,
      failure(
        COULD_NOT_COMPARE,
        `cannot read the web Template at ${ref}: ${error instanceof Error ? error.message : String(error)}`,
      ),
    );
  } finally {
    source.close();
  }

  const short = source.commit.slice(0, 7);
  const count = fileDifferences.length + versionDifferences.length;
  if (count === 0) {
    process.stdout.write(`No drift from the web Template's ${ref} (${short}).\n`);
    return 0;
  }
  for (const difference of fileDifferences) {
    process.stdout.write(`${difference.path}: ${difference.kind}\n`);
  }
  for (const difference of versionDifferences) {
    process.stdout.write(
      `${difference.name}: ${difference.here} here, ${difference.there} in the web Template\n`,
    );
  }
  return report(
    NAME,
    failure(
      1,
      `${count} difference(s) from the web Template's ${ref} (${short}). Change the web Template first, then copy across.`,
    ),
  );
}

process.exitCode = run();
