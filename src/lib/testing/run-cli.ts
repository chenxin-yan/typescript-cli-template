import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

/** What a user of the command observes when it ends. */
type CliRun = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
};

type RunOptions = {
  /** Environment variables the command sees, in addition to a `PATH` that finds the pinned Node. */
  env?: Readonly<Record<string, string>>;
  /**
   * Give the command a terminal for stdout and stderr, as when a user runs it in a shell, instead
   * of pipes. A terminal merges the two streams, so `stdout` holds everything the command wrote
   * and `stderr` is empty. It uses the `script` program (util-linux, on Linux), which is not a
   * dependency of this repository.
   */
  terminal?: boolean;
};

const entry = resolve(import.meta.dirname, "../../cli.ts");

/** The words as one `sh` command line: each wrapped in single quotes. */
function shellLine(words: ReadonlyArray<string>): string {
  return words.map((word) => `'${word.replaceAll("'", "'\\''")}'`).join(" ");
}

/**
 * Runs the real command as a subprocess in a new temporary directory, the way a user's shell
 * would: the entry file is executed itself, so its `#!` line and executable bit are part of what
 * is tested. Nothing inside the process is replaced. The command's `PATH` holds only the Node
 * that runs the tests, so the `#!` line finds the pinned Node and not the machine's default. The
 * command sees no other variable of the test runner's environment.
 */
export async function runCli(
  args: ReadonlyArray<string>,
  { env = {}, terminal = false }: RunOptions = {},
): Promise<CliRun> {
  const cwd = await mkdtemp(join(tmpdir(), "cli-run-"));
  try {
    return await new Promise<CliRun>((settle, fail) => {
      const program = terminal ? "script" : entry;
      const programArgs = terminal ? ["-qec", shellLine([entry, ...args]), "/dev/null"] : args;
      const child = spawn(program, programArgs, {
        cwd,
        env: { ...env, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` },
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
        settle({ stdout: stdout.replaceAll("\r\n", "\n"), stderr, exitCode });
      });
    });
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
