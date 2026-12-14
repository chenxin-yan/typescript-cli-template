import { z } from "zod";

export const commandResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), output: z.string() }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

/**
 * What a Command returns. `ok: true` carries the result the user asked for; `ok: false` is an
 * expected failure with a message for the user. A Command throws only for a bug.
 */
export type CommandResult = z.infer<typeof commandResultSchema>;

/** What the process does with a result: the text to write, the stream it goes to, the exit code. */
type ProcessOutput = {
  stream: "stdout" | "stderr";
  text: string;
  exitCode: 0 | 1;
};

/**
 * Results go to stdout with exit code 0; expected failures go to stderr with exit code 1. Exit
 * code 2, a usage error, never reaches here: the framework reports it before a Command runs.
 */
export function toProcessOutput(result: CommandResult): ProcessOutput {
  if (result.ok) {
    return { stream: "stdout", text: `${result.output}\n`, exitCode: 0 };
  }
  return { stream: "stderr", text: `${result.message}\n`, exitCode: 1 };
}
