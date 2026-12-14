#!/usr/bin/env node
import { Crust, defineExtension } from "@crustjs/core";
import { didYouMean, help, version } from "@crustjs/extensions";
import packageJson from "../package.json" with { type: "json" };
import { slugCommand } from "./features/slug/slug-command.ts";
import { type CommandResult, commandResultSchema, toProcessOutput } from "./lib/command-result.ts";
import { usageErrors } from "./lib/usage-errors.ts";

// A Command returns a `CommandResult` and writes nothing itself. Crust hands the returned value
// to this hook untyped, so it is parsed here; help, version and usage errors return none.
const settled: { result?: CommandResult } = {};
const keepResult = defineExtension("app:keep-result").postRun((_context, outcome) => {
  if (outcome.status === "completed" && outcome.result !== undefined) {
    settled.result = commandResultSchema.parse(outcome.result);
  }
});

const app = new Crust(packageJson.name, {
  description: packageJson.description,
  version: packageJson.version,
})
  .extend(version(), help(), didYouMean(), usageErrors, keepResult)
  .add(slugCommand);

await app.execute();

// The one place a result becomes output and an exit code.
if (settled.result !== undefined) {
  const { stdout, stderr, exitCode } = toProcessOutput(settled.result);
  process.stdout.write(stdout);
  process.stderr.write(stderr);
  process.exitCode = exitCode;
}
