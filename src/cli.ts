#!/usr/bin/env node
import { Crust, defineExtension, execute } from "crustjs";
import { didYouMean, help, version } from "crustjs/extensions";
import packageJson from "../package.json" with { type: "json" };
import { slugCommand } from "./features/slug/slug-command.ts";
import { commandResultSchema, toProcessOutput } from "./lib/command-result.ts";
import { usageErrors } from "./lib/usage-errors.ts";

// Crust passes the result as unknown, so validate it once at the entry point.
const printResult = defineExtension("app:print-result").onResult((result) => {
  if (result === undefined) {
    return undefined;
  }
  const output = toProcessOutput(commandResultSchema.parse(result));
  return {
    exitCode: output.exitCode,
    print({ stdout, stderr }) {
      stdout.write(output.stdout);
      stderr.write(output.stderr);
    },
  };
});

const app = new Crust(packageJson.name, {
  description: packageJson.description,
  version: packageJson.version,
})
  .extend(version(), help(), didYouMean(), usageErrors, printResult)
  .add(slugCommand);

await execute(app);
