// The logic of `pnpm init:project` (scripts/init-project.ts). It runs before `pnpm install`, so it
// imports nothing but Node and validates its inputs by hand (coding-standards-repo.md).

/** The name the CLI Template ships under. Setup replaces it; CI fails if it is left behind. */
export const TEMPLATE_NAME = "typescript-cli-template";

/** The committed record of the name setup used, relative to the repository root. */
export const SETUP_RECORD_PATH = "config/setup.json";

/** Files that carry the Template's name, relative to the repository root. */
export const RENAMED_FILES = ["package.json", "README.md", "AGENTS.md"] as const;

/** Template-only files and folders that setup deletes. */
export const TEMPLATE_ONLY_PATHS = [
  "scripts/template",
  "scripts/fresh-copy.setup.test.ts",
  ".github/workflows/drift.yml",
] as const;

/** Template-only scripts that setup removes from package.json. */
export const TEMPLATE_ONLY_SCRIPTS = [
  "check:shared",
  "sync:shared",
  "check:drift",
  "test:setup",
] as const;

/**
 * Files with Template-only text between a start and an end marker (see `removeTemplateOnly`).
 * The marker is written in the comment syntax of the file.
 */
export const MARKED_FILES = [
  "README.md",
  "AGENTS.md",
  "GLOSSARY.md",
  "docs/development/coding-standards-repo.md",
  "vitest.config.ts",
  ".github/workflows/ci.yml",
] as const;

/**
 * Files that name the Template on purpose and stay in every CLI App: the setup command's constant
 * and the CI workflow's name guard (which compares the repository with the Template's).
 */
export const KEEPS_TEMPLATE_NAME = ["scripts/setup.ts", ".github/workflows/ci.yml"] as const;

const START = "template-only:start";
const END = "template-only:end";
const MAX_NAME_LENGTH = 100;
// Lowercase words joined by single hyphens: valid as an npm package name and a command name.
const VALID_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type AppName = { ok: true; name: string } | { ok: false; error: string };

export function parseAppName(input: string): AppName {
  if (input.length > 0 && input.length <= MAX_NAME_LENGTH && VALID_NAME.test(input)) {
    return { ok: true, name: input };
  }
  return {
    ok: false,
    error: `Invalid App name "${input}": use lowercase letters, digits and single hyphens (for example my-tool), at most ${MAX_NAME_LENGTH} characters.`,
  };
}

/** The committed record of a setup. */
type SetupRecord = { name: string };

/** Reads the setup record file's text; null when it is not a valid record. */
export function parseSetupRecord(text: string): SetupRecord | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const name: unknown = Reflect.get(value, "name");
  if (typeof name !== "string") return null;
  const parsed = parseAppName(name);
  return parsed.ok ? { name: parsed.name } : null;
}

type Change = { line: number; before: string; after: string };

/** Replaces the Template name in `text` and reports each changed line. */
export function renameInText(text: string, name: string): { text: string; changes: Change[] } {
  const changes: Change[] = [];
  const lines = text.split("\n").map((before, index) => {
    if (!before.includes(TEMPLATE_NAME)) return before;
    const after = before.replaceAll(TEMPLATE_NAME, name);
    changes.push({ line: index + 1, before, after });
    return after;
  });
  return { text: lines.join("\n"), changes };
}

type Removal = { ok: true; text: string; removed: number } | { ok: false; error: string };

type Regions = { ok: true; ranges: [number, number][] } | { ok: false; error: string };

/** The `[start, end]` line indexes of each marked region, or the first marker out of place. */
function findRegions(lines: readonly string[]): Regions {
  const ranges: [number, number][] = [];
  let start: number | null = null;
  for (const [index, line] of lines.entries()) {
    if (line.includes(START)) {
      if (start !== null)
        return { ok: false, error: `line ${index + 1}: ${START} inside a region.` };
      start = index;
    } else if (line.includes(END)) {
      if (start === null) return { ok: false, error: `line ${index + 1}: ${END} without a start.` };
      ranges.push([start, index]);
      start = null;
    }
  }
  if (start !== null) return { ok: false, error: `${START} without an end.` };
  return { ok: true, ranges };
}

/**
 * Removes every region from a line containing `template-only:start` to a line containing
 * `template-only:end`, both lines included. When a region sat between two blank lines, one of them
 * goes too, so no double blank line is left. Unbalanced markers are an error.
 */
export function removeTemplateOnly(text: string): Removal {
  const lines = text.split("\n");
  const found = findRegions(lines);
  if (!found.ok) return found;
  const dropped = new Set<number>();
  for (const [start, end] of found.ranges) {
    for (let index = start; index <= end; index += 1) dropped.add(index);
    if (lines[start - 1] === "" && lines[end + 1] === "") dropped.add(end + 1);
  }
  const kept = lines.filter((_, index) => !dropped.has(index));
  return { ok: true, text: kept.join("\n"), removed: dropped.size };
}

type PackageEdit = { ok: true; text: string; removed: string[] } | { ok: false; error: string };

const isStringMap = (value: unknown): value is Record<string, string> =>
  typeof value === "object" &&
  value !== null &&
  Object.values(value).every((entry) => typeof entry === "string");

/** Removes the named scripts from package.json's text; every other key and its order stay. */
export function editPackageJson(text: string, scripts: readonly string[]): PackageEdit {
  let pkg: unknown;
  try {
    pkg = JSON.parse(text);
  } catch {
    return { ok: false, error: "package.json is not valid JSON." };
  }
  if (typeof pkg !== "object" || pkg === null || Array.isArray(pkg)) {
    return { ok: false, error: "package.json is not a JSON object." };
  }
  const map: unknown = Reflect.get(pkg, "scripts");
  const removed: string[] = [];
  if (isStringMap(map)) {
    for (const name of scripts) {
      if (name in map) {
        Reflect.deleteProperty(map, name);
        removed.push(name);
      }
    }
  }
  return { ok: true, text: `${JSON.stringify(pkg, null, 2)}\n`, removed };
}
