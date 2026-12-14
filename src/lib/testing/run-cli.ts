import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";

/** What a user of the command observes when it ends. */
type CliRun = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
};

const entry = resolve(import.meta.dirname, "../../cli.ts");

/**
 * Runs the real command as a subprocess in a new temporary directory, the way a user's shell
 * would: the entry file is executed itself, so its `#!` line and executable bit are part of what
 * is tested. Nothing inside the process is replaced. The Node that runs the tests is put first on
 * `PATH`, so the `#!` line finds the pinned Node and not the machine's default.
 */
export async function runCli(args: ReadonlyArray<string>): Promise<CliRun> {
  const cwd = await mkdtemp(join(tmpdir(), "cli-run-"));
  try {
    return await new Promise<CliRun>((settle, fail) => {
      const child = spawn(entry, args, {
        cwd,
        env: { PATH: `${dirname(process.execPath)}${delimiter}${process.env["PATH"] ?? ""}` },
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let stderr = "";
      child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
        stdout += chunk;
      });
      child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
        stderr += chunk;
      });
      child.on("error", fail);
      child.on("close", (exitCode) => {
        settle({ stdout, stderr, exitCode });
      });
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
