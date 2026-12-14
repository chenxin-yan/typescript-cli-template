// Template-only: what the Template commands (check-shared, check-drift, sync-shared) share: the
// manifest's location, flag parsing, the root and the failure vocabulary. Each command is a function
// that returns its exit code, so it can close its source on every path; none calls `process.exit`.
// Runs with no installed dependencies.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs, type ParseArgsOptionsConfig } from "node:util";
import { parseManifest, type Manifest } from "./manifest.ts";

/** The Shared-file manifest, relative to the repository root. */
export const MANIFEST_FILE = "scripts/template/shared-files.json";

/** 1 is an expected failure, 2 a usage error, 3 (check-drift only) a comparison that could not be made. */
type ExitCode = 1 | 2 | 3;

/** A process exit status: 0 for success, else an `ExitCode`. */
export type Status = 0 | ExitCode;

/** What a step returns when the command must stop: the exit code and the message for stderr. */
export type Failure = { ok: false; code: ExitCode; message: string };

export function failure(code: ExitCode, message: string): Failure {
  return { ok: false, code, message };
}

/** Writes `<command>: <message>` to stderr and returns the failure's exit code. */
export function report(command: string, failed: Failure): ExitCode {
  process.stderr.write(`${command}: ${failed.message}\n`);
  return failed.code;
}

/** Parses the command line strictly; an unknown flag is a usage error (exit 2). */
export function parseFlags<const T extends ParseArgsOptionsConfig>(options: T) {
  try {
    return { ok: true as const, values: parseArgs({ options, strict: true }).values };
  } catch (error) {
    return failure(2, error instanceof Error ? error.message : String(error));
  }
}

/** The repository root: `--root` made absolute, else the repository this script is in. */
export function resolveRoot(flag: string | undefined): string {
  return resolve(flag ?? join(import.meta.dirname, "..", ".."));
}

type ManifestResult = { ok: true; manifest: Manifest } | Failure;

/** Reads and parses the manifest under `root`. `code` is the exit code when it cannot be read. */
export function readManifest(root: string, code: ExitCode): ManifestResult {
  let text;
  try {
    text = readFileSync(join(root, MANIFEST_FILE), "utf8");
  } catch {
    return failure(code, `cannot read ${MANIFEST_FILE} in ${root}`);
  }
  const parsed = parseManifest(text);
  return parsed.ok ? parsed : failure(code, `${MANIFEST_FILE}: ${parsed.message}`);
}
