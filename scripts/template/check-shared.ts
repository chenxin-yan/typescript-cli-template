// Template-only (setup removes the whole scripts/template/ folder): fails when a Shared file in the
// working tree differs from the web Template at the manifest's commit. Run by Node with no
// installed dependencies: pnpm check:shared [--source <path to a local web Template checkout>]
import { compareSharedFiles } from "./compare.ts";
import { failure, parseFlags, readManifest, report, resolveRoot, type Status } from "./cli.ts";
import { openSource, type SourceLocation } from "./source.ts";

const NAME = "check-shared";

function run(): Status {
  const flags = parseFlags({
    source: { type: "string" },
    root: { type: "string" },
    "working-tree": { type: "boolean" },
  });
  if (!flags.ok) return report(NAME, flags);
  const { values } = flags;

  const root = resolveRoot(values.root);
  const read = readManifest(root, 1);
  if (!read.ok) return report(NAME, read);
  const { manifest } = read;

  if (values["working-tree"] === true && values.source === undefined) {
    return report(NAME, failure(2, "--working-tree needs --source <path>"));
  }
  let location: SourceLocation = { kind: "github", repository: manifest.repository };
  if (values.source !== undefined) {
    location = {
      kind: values["working-tree"] === true ? "working-tree" : "local",
      path: values.source,
    };
  }
  const opened = openSource(location, manifest.commit);
  if (!opened.ok) return report(NAME, failure(1, opened.message));

  const short = manifest.commit.slice(0, 7);
  let differences;
  try {
    differences = compareSharedFiles(root, manifest, opened.source);
  } finally {
    opened.source.close();
  }

  if (differences.length === 0) {
    process.stdout.write(`Shared files match the web Template at ${short}.\n`);
    return 0;
  }
  for (const difference of differences) {
    process.stdout.write(`${difference.path}: ${difference.kind}\n`);
  }
  return report(
    NAME,
    failure(
      1,
      `${differences.length} Shared file(s) differ from the web Template at ${short}. Change a Shared file in the web Template first, then copy it again.`,
    ),
  );
}

process.exitCode = run();
