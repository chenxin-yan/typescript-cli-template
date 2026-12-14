import { lstat, mkdir, readFile, readlink, rm, symlink } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";

/** One command a CLI App puts on `PATH`: its name and the entry file it links to. */
type Bin = { name: string; entry: string };

type Outcome = { ok: true; message: string } | { ok: false; message: string };

const root = resolve(import.meta.dirname, "..");

const packageSchema = z.object({ bin: z.record(z.string(), z.string()) });

/** Reads the command names from `bin` at run time, so a renamed command needs no change here. */
async function readBins(): Promise<Array<Bin>> {
  const { bin } = packageSchema.parse(
    JSON.parse(await readFile(join(root, "package.json"), "utf8")),
  );
  return Object.entries(bin).map(([name, entry]) => ({ name, entry: resolve(root, entry) }));
}

/** Parses `--dir` (default `~/.local/bin`). A bad option prints usage to stderr and exits 2. */
function readTargetDir(command: string): string {
  try {
    const { values } = parseArgs({
      options: { dir: { type: "string", default: join(homedir(), ".local", "bin") } },
      allowPositionals: false,
    });
    return resolve(values.dir);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${reason}\nUsage: ${command} [--dir <directory>]\n`);
    return process.exit(2);
  }
}

/** What is at `path`: nothing, a symlink to the entry, or something this script did not create. */
async function inspect(path: string, entry: string): Promise<"missing" | "ours" | "foreign"> {
  const stats = await lstat(path).catch((error: unknown) => {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  });
  if (stats === undefined) {
    return "missing";
  }
  if (!stats.isSymbolicLink()) {
    return "foreign";
  }
  return resolve(dirname(path), await readlink(path)) === entry ? "ours" : "foreign";
}

async function install({ name, entry }: Bin, dir: string): Promise<Outcome> {
  const path = join(dir, name);
  const state = await inspect(path, entry);
  if (state === "ours") {
    return { ok: true, message: `${name} is already installed: ${path} -> ${entry}` };
  }
  if (state === "foreign") {
    return {
      ok: false,
      message: `${path} exists and was not created by this script; left as it is`,
    };
  }
  await mkdir(dir, { recursive: true });
  await symlink(entry, path);
  return { ok: true, message: `installed ${name}: ${path} -> ${entry}` };
}

async function uninstall({ name, entry }: Bin, dir: string): Promise<Outcome> {
  const path = join(dir, name);
  const state = await inspect(path, entry);
  if (state === "missing") {
    return { ok: true, message: `${name} is not installed: nothing at ${path}` };
  }
  if (state === "foreign") {
    return { ok: false, message: `${path} was not created by this script; left as it is` };
  }
  await rm(path);
  return { ok: true, message: `removed ${name}: ${path}` };
}

/** Runs install or uninstall for every `bin` command; the exit code is 1 if any was refused. */
export async function runBinLink(mode: "install" | "uninstall"): Promise<void> {
  const dir = readTargetDir(`${mode}-bin`);
  const apply = mode === "install" ? install : uninstall;
  for (const bin of await readBins()) {
    const outcome = await apply(bin, dir);
    if (outcome.ok) {
      process.stdout.write(`${outcome.message}\n`);
    } else {
      process.stderr.write(`${outcome.message}\n`);
      process.exitCode = 1;
    }
  }
}
