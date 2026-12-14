import { z } from "zod";

export const commandResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), output: z.string(), diagnostic: z.string().optional() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

/**
 * What a Command returns. `ok: true` carries the result the user asked for (`output`) and may
 * carry a `diagnostic` about how it was made, such as a warning; `ok: false` is an expected
 * failure with a message for the user. A Command throws only for a bug.
 */
export type CommandResult = z.infer<typeof commandResultSchema>;

/** What the process does with a result: the text for each stream (empty for none) and the exit code. */
type ProcessOutput = {
  stdout: string;
  stderr: string;
  exitCode: 0 | 1;
};

const line = (text: string): string => `${text}\n`;

/**
 * Results go to stdout and diagnostics to stderr, with exit code 0; an expected failure goes to
 * stderr alone, with exit code 1. Exit code 2, a usage error, never reaches here: it is reported
 * before a Command runs.
 */
export function toProcessOutput(result: CommandResult): ProcessOutput {
  if (result.ok) {
    return {
      stdout: line(result.output),
      stderr: result.diagnostic === undefined ? "" : line(result.diagnostic),
      exitCode: 0,
    };
  }
  return { stdout: "", stderr: line(result.message), exitCode: 1 };
}
