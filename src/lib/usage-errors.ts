import { CrustError, defineExtension, type ValidationErrorDetails } from "crustjs";
import { renderHelp } from "crustjs/extensions";
import { env } from "./env.ts";

/** The first line of a message, ending in a full stop or a question mark. */
function oneLine(message: string): string {
  const [first = ""] = message.split("\n");
  return /[.?!]$/.test(first) ? first : `${first}.`;
}

type Issue = ValidationErrorDetails["issues"][number];

/**
 * One line for a failed argument or flag. A Zod schema that owns an argument reports a missing
 * one as "expected string, received undefined", so a value that was never given is reported as
 * missing here instead.
 */
function issueLine(issue: Issue, given: (argument: string) => boolean): string {
  const [kind, name = ""] = issue.path.split(/\.(.*)/s);
  if (kind === "args") {
    return given(name)
      ? oneLine(`Invalid argument <${name}>: ${issue.message}`)
      : `Missing argument <${name}>.`;
  }
  if (kind === "flags") {
    return oneLine(`Invalid flag --${name}: ${issue.message}`);
  }
  return oneLine(issue.message);
}

/**
 * Reports a usage error (an unknown Command, a wrong flag, a missing or invalid argument) as one
 * line, a blank line and the usage of the Command it was meant for, all on stderr. Crust ends
 * the run with exit code 2.
 */
export const usageErrors = defineExtension("app:usage-errors").onError((error, context) => {
  if (
    !(error instanceof CrustError) ||
    !(error.is("PARSE") || error.is("VALIDATION") || error.is("COMMAND_NOT_FOUND"))
  ) {
    return undefined;
  }
  return async () => {
    // Read the message after every onError hook has run, including didYouMean().
    const issue = error.is("VALIDATION") ? error.details?.issues[0] : undefined;
    const line =
      issue === undefined
        ? oneLine(error.message)
        : issueLine(issue, (argument) => context.input.args[argument] !== undefined);
    const usage = await renderHelp(context.command, context.commandPath, {
      output: { isTTY: context.stderr.isTTY && env.colour, columns: context.stderr.columns },
    });
    context.stderr(`Error: ${line}\n\n${usage}`);
  };
});
