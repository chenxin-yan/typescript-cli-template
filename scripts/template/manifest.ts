// Template-only: the Shared-file manifest. Runs with no installed dependencies, so the input is
// validated by hand with type guards instead of Zod (coding-standards-repo.md).

export type Manifest = {
  /** The web Template's GitHub repository, as `owner/name`. */
  repository: string;
  /** The full commit of the web Template the Shared files were copied from. */
  commit: string;
  /** Shared file paths relative to the repository root. A path ending in `/` is a directory: every file under it is shared. */
  paths: string[];
};

/** A full 40-character commit hash. */
export const COMMIT_HASH = /^[0-9a-f]{40}$/;

type ParseResult = { ok: true; manifest: Manifest } | { ok: false; message: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function pathProblem(path: string): string | undefined {
  if (path === "" || path.startsWith("/")) {
    return "must be a relative path";
  }
  if (path.split("/").some((part) => part === ".." || part === ".")) {
    return "must stay inside the repository";
  }
  return undefined;
}

export function parseManifest(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: "the manifest is not valid JSON" };
  }
  if (!isRecord(data)) {
    return { ok: false, message: "the manifest must be a JSON object" };
  }

  const { repository, commit, paths } = data;
  if (typeof repository !== "string" || !/^[\w.-]+\/[\w.-]+$/.test(repository)) {
    return { ok: false, message: "`repository` must be a string like owner/name" };
  }
  if (typeof commit !== "string" || !COMMIT_HASH.test(commit)) {
    return { ok: false, message: "`commit` must be a full 40-character commit hash" };
  }
  if (!Array.isArray(paths) || paths.length === 0) {
    return { ok: false, message: "`paths` must be a non-empty list" };
  }

  const checked: string[] = [];
  for (const path of paths) {
    if (typeof path !== "string") {
      return { ok: false, message: "`paths` must hold only strings" };
    }
    const problem = pathProblem(path);
    if (problem !== undefined) {
      return { ok: false, message: `\`paths\` entry "${path}" ${problem}` };
    }
    if (checked.includes(path)) {
      return { ok: false, message: `\`paths\` lists "${path}" twice` };
    }
    checked.push(path);
  }

  return { ok: true, manifest: { repository, commit, paths: checked } };
}
