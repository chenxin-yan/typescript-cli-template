#!/usr/bin/env node
import { Crust, defineExtension, execute } from "crustjs";
import { didYouMean, help, version } from "crustjs/extensions";
import packageJson from "../package.json" with { type: "json" };
import { slugCommand } from "./features/slug/slug-command.ts";
import { commandResultSchema, toProcessOutput } from "./lib/command-result.ts";
import { usageErrors } from "./lib/usage-errors.ts";

// A Command returns a `CommandResult` and writes nothing itself. Crust hands the returned value
// to this hook untyped, so it is parsed here; help, version and usage errors return none.
let resultExitCode = 0;
const printResult = defineExtension("app:print-result").postRun(({ stdout, stderr }, outcome) => {
  if (outcome.status === "completed" && outcome.result !== undefined) {
    const output = toProcessOutput(commandResultSchema.parse(outcome.result));
    stdout.write(output.stdout);
    stderr.write(output.stderr);
    resultExitCode = output.exitCode;
  }
});

const app = new Crust(packageJson.name, {
  description: packageJson.description,
  version: packageJson.version,
})
  .extend(version(), help(), didYouMean(), usageErrors, printResult)
  .add(slugCommand);

// A Command's expected failure must not override a failure from Crust itself.
if ((await execute(app)) === 0) {
  process.exitCode = resultExitCode;
}
