import { defineCommand } from "@crustjs/core";
import type { CommandResult } from "../../../lib/command-result.ts";
import { slugOf } from "../slug.ts";
import { slugText } from "./make-input.ts";

export const makeCommand = defineCommand(
  "make",
  { description: "Print the Slug of a piece of text" },
  (command) =>
    command
      // A schema owns the whole argument, so it is required because `slugText` rejects a
      // missing value. Use a schema where a built-in `type` cannot state the rule.
      .args({ name: "text", schema: slugText, description: "Text to make the Slug from" })
      .flags({
        "max-length": {
          type: "integer",
          min: 1,
          valueName: "characters",
          description: "Cut the Slug to at most this many characters",
        },
      })
      .action(({ args, flags }): CommandResult => {
        const maxLength = flags["max-length"];
        const slug = slugOf(args.text, { maxLength });
        const fullLength = slugOf(args.text).length;
        // The Slug is the result (stdout); that it was cut is a diagnostic (stderr), so a script
        // reading stdout gets the Slug alone.
        return slug.length < fullLength
          ? {
              ok: true,
              output: slug,
              diagnostic: `Cut to at most ${maxLength} characters; the full Slug has ${fullLength}.`,
            }
          : { ok: true, output: slug };
      }),
);
