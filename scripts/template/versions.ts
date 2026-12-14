// Template-only: the exact versions both templates are meant to pin the same. Runs with no
// installed dependencies, so the input is validated by hand (coding-standards-repo.md).

/** Version per name: a dependency's own name, or a label such as `engines.node` for a pin. */
export type Versions = Record<string, string>;

type ReadResult = { ok: true; versions: Versions } | { ok: false; error: string };

type VersionDifference = { name: string; here: string; there: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The version mise.toml pins for a tool, or undefined when it pins none. */
function misePin(miseText: string, tool: string): string | undefined {
  return new RegExp(`^${tool}\\s*=\\s*"([^"]+)"`, "m").exec(miseText)?.[1];
}

function dependencySection(
  data: Record<string, unknown>,
  section: string,
): { ok: true; versions: Versions } | { ok: false; error: string } {
  const value = data[section];
  if (value === undefined) {
    return { ok: true, versions: {} };
  }
  if (!isRecord(value)) {
    return { ok: false, error: `package.json: "${section}" must be an object` };
  }
  const versions: Versions = {};
  for (const [name, version] of Object.entries(value)) {
    if (typeof version !== "string") {
      return { ok: false, error: `package.json: the version of "${name}" must be a string` };
    }
    versions[name] = version;
  }
  return { ok: true, versions };
}

/** Every dependency version in package.json plus the Node and pnpm pins in package.json and mise.toml. */
export function readVersions(packageJsonText: string, miseText: string): ReadResult {
  let data: unknown;
  try {
    data = JSON.parse(packageJsonText);
  } catch {
    return { ok: false, error: "package.json is not valid JSON" };
  }
  if (!isRecord(data)) {
    return { ok: false, error: "package.json must be a JSON object" };
  }

  const versions: Versions = {};
  for (const section of ["dependencies", "devDependencies"]) {
    const result = dependencySection(data, section);
    if (!result.ok) {
      return result;
    }
    Object.assign(versions, result.versions);
  }

  const pins: Record<string, string | undefined> = {
    "mise.toml node": misePin(miseText, "node"),
    "mise.toml pnpm": misePin(miseText, "pnpm"),
    "engines.node": isRecord(data["engines"])
      ? stringOrUndefined(data["engines"]["node"])
      : undefined,
    "packageManager pnpm": stringOrUndefined(data["packageManager"])?.replace(/^pnpm@/, ""),
  };
  for (const [name, version] of Object.entries(pins)) {
    if (version !== undefined) {
      versions[name] = version;
    }
  }
  return { ok: true, versions };
}

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

/** Names both sides pin to different versions, sorted by name. A name on one side only is not drift. */
export function compareVersions(here: Versions, there: Versions): VersionDifference[] {
  const differences: VersionDifference[] = [];
  for (const [name, hereVersion] of Object.entries(here)) {
    const thereVersion = there[name];
    if (thereVersion !== undefined && thereVersion !== hereVersion) {
      differences.push({ name, here: hereVersion, there: thereVersion });
    }
  }
  return differences.toSorted((a, b) => a.name.localeCompare(b.name));
}
