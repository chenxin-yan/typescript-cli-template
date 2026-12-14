// Sets up a CLI App generated from the CLI Template: `pnpm init:project <name> [--interactive]`.
// Run once, from the repository root, before `pnpm install`. It imports nothing but Node and
// ./setup.ts, so it needs no installed dependency. Exit codes: 0 done or already done, 1 setup
// refused or failed, 2 usage error.
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import {
  editPackageJson,
  MARKED_FILES,
  parseAppName,
  parseSetupRecord,
  removeTemplateOnly,
  renameInText,
  RENAMED_FILES,
  SETUP_RECORD_PATH,
  TEMPLATE_NAME,
  TEMPLATE_ONLY_PATHS,
  TEMPLATE_ONLY_SCRIPTS,
} from "./setup.ts";

const USAGE = "Usage: pnpm init:project <name> [--interactive]";

function fail(message: string, code: 1 | 2): never {
  console.error(message);
  return process.exit(code);
}

let nameArg: string | undefined;
let interactive = false;
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { interactive: { type: "boolean", default: false } },
  });
  if (positionals.length > 1)
    fail(`Expected one App name, got ${positionals.length}.\n${USAGE}`, 2);
  nameArg = positionals[0];
  interactive = values.interactive;
} catch (error) {
  fail(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`, 2);
}

// Ask for the name when there is none and a person can answer: --interactive, or a terminal.
if (nameArg === undefined) {
  if (!interactive && !process.stdin.isTTY) {
    fail(`Missing the App name. Example: pnpm init:project my-tool\n${USAGE}`, 2);
  }
  const reader = createInterface({ input: process.stdin });
  process.stdout.write("App name: ");
  const next = await reader[Symbol.asyncIterator]().next();
  reader.close();
  nameArg = (next.done ? "" : next.value).trim();
}
const parsed = parseAppName(nameArg);
if (!parsed.ok) fail(parsed.message, 2);
const { name } = parsed;

if (existsSync(SETUP_RECORD_PATH)) {
  const parsedRecord = parseSetupRecord(readFileSync(SETUP_RECORD_PATH, "utf8"));
  if (!parsedRecord.ok) {
    fail(`${SETUP_RECORD_PATH} is not a valid setup record: ${parsedRecord.message}`, 1);
  }
  if (parsedRecord.record.name !== name) {
    fail(
      `This App is already set up as "${parsedRecord.record.name}" and setup never renames it again; you asked for "${name}".`,
      1,
    );
  }
  console.log(`Already set up as "${name}": nothing to change.`);
  process.exit(0);
}

/** The path itself when it is a file, else every file under it. */
function filesUnder(path: string): string[] {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path)
    .toSorted()
    .flatMap((entry) => filesUnder(join(path, entry)));
}

// Read and edit everything before writing anything, so a failure changes no file.
type Edit = { path: string; text: string; lines: string[] };
const edits: Edit[] = [];
let renamed = 0;
const renamedFiles = new Set<string>(RENAMED_FILES);
const markedFiles = new Set<string>(MARKED_FILES);
for (const path of new Set([...RENAMED_FILES, ...MARKED_FILES])) {
  if (!existsSync(path)) continue;
  let text = readFileSync(path, "utf8");
  const lines: string[] = [];
  if (renamedFiles.has(path)) {
    const result = renameInText(text, name);
    text = result.text;
    renamed += result.changes.length;
    for (const change of result.changes) {
      lines.push(`${path}:${change.line}\n  - ${change.before.trim()}\n  + ${change.after.trim()}`);
    }
  }
  if (markedFiles.has(path)) {
    const result = removeTemplateOnly(text);
    if (!result.ok) fail(`${path}: ${result.message}`, 1);
    text = result.text;
    // One block per run of consecutive lines, headed by the first line's number.
    let block: string[] = [];
    let previous = 0;
    for (const entry of result.removed) {
      if (entry.line !== previous + 1 && block.length > 0) {
        lines.push(block.join("\n"));
        block = [];
      }
      if (block.length === 0) block.push(`${path}:${entry.line}`);
      block.push(`  - ${entry.text.trim()}`);
      previous = entry.line;
    }
    if (block.length > 0) lines.push(block.join("\n"));
  }
  if (lines.length > 0) edits.push({ path, text, lines });
}
if (renamed === 0) {
  fail(`Nothing to rename: "${TEMPLATE_NAME}" is not in ${RENAMED_FILES.join(", ")}.`, 1);
}
const packageEdit = edits.find((edit) => edit.path === "package.json");
const packageScripts = editPackageJson(
  packageEdit?.text ?? readFileSync("package.json", "utf8"),
  TEMPLATE_ONLY_SCRIPTS,
);
if (!packageScripts.ok) fail(packageScripts.message, 1);

for (const path of TEMPLATE_ONLY_PATHS) {
  if (!existsSync(path)) continue;
  for (const file of filesUnder(path)) console.log(`deleted ${file}`);
  rmSync(path, { recursive: true });
}
for (const { path, text, lines } of edits) {
  if (path !== "package.json") writeFileSync(path, text);
  for (const line of lines) console.log(line);
}
writeFileSync("package.json", packageScripts.text);
for (const script of packageScripts.removed) console.log(`package.json: removed script ${script}`);
mkdirSync(dirname(SETUP_RECORD_PATH), { recursive: true });
writeFileSync(SETUP_RECORD_PATH, `${JSON.stringify({ name }, null, 2)}\n`);
console.log(`\nRenamed ${renamed} line(s) to "${name}" and wrote ${SETUP_RECORD_PATH}.`);
console.log("Review with git diff, then commit.");
