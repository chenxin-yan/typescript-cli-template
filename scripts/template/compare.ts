// Template-only: compares the working tree's Shared files with the web Template's.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Manifest } from "./manifest.ts";
import type { Source } from "./source.ts";

type Difference = {
  path: string;
  kind: "differs" | "missing in the working tree" | "missing in the source";
};

type TreeFile = { path: string; executable: boolean };

function isExecutable(mode: number): boolean {
  return (mode & 0o111) !== 0;
}

function treeFiles(root: string, entry: string): TreeFile[] {
  const target = join(root, entry);
  let stat;
  try {
    stat = statSync(target);
  } catch {
    return [];
  }
  if (!stat.isDirectory()) {
    return [{ path: entry, executable: isExecutable(stat.mode) }];
  }
  return readdirSync(target)
    .flatMap((name) => treeFiles(root, `${entry.replace(/\/$/, "")}/${name}`))
    .toSorted((a, b) => a.path.localeCompare(b.path));
}

/** Every difference between the manifest's paths in `root` and in `source`, sorted by path. */
export function compareSharedFiles(root: string, manifest: Manifest, source: Source): Difference[] {
  const differences: Difference[] = [];
  for (const entry of manifest.paths) {
    const inSource = new Map(source.list(entry).map((file) => [file.path, file]));
    const inTree = new Map(treeFiles(root, entry).map((file) => [file.path, file]));
    // A listed file is reported when absent from both sides; a directory only has what it holds.
    const paths = new Set([...inSource.keys(), ...inTree.keys()]);
    if (!entry.endsWith("/")) {
      paths.add(entry);
    }
    for (const path of paths) {
      const sourceFile = inSource.get(path);
      const treeFile = inTree.get(path);
      if (sourceFile === undefined) {
        differences.push({ path, kind: "missing in the source" });
      } else if (treeFile === undefined) {
        differences.push({ path, kind: "missing in the working tree" });
      } else if (
        sourceFile.executable !== treeFile.executable ||
        !Buffer.from(source.read(path)).equals(readFileSync(join(root, path)))
      ) {
        differences.push({ path, kind: "differs" });
      }
    }
  }
  return differences.toSorted((a, b) => a.path.localeCompare(b.path));
}
