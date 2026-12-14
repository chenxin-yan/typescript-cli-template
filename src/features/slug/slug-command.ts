import { defineCommand } from "@crustjs/core";
import { checkCommand } from "./check/check-command.ts";
import { makeCommand } from "./make/make-command.ts";

export const slugCommand = defineCommand(
  "slug",
  { description: "Work with Slugs (the Example feature)" },
  (command) => command.add(makeCommand).add(checkCommand),
);
