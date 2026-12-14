import { defineCommand } from "@crustjs/core";
import type { CommandResult } from "../../../lib/command-result.ts";
import { slugOf } from "../slug.ts";
import { slugCandidate } from "./check-input.ts";

export const checkCommand = defineCommand(
  "check",
  { description: "Check that a piece of text is already a Slug" },
  (command) =>
    command
      .args({ name: "text", schema: slugCandidate, description: "Text to check" })
      .action(({ args }): CommandResult => {
        const slug = slugOf(args.text);
        if (slug === args.text) {
          return { ok: true, output: slug };
        }
        // An expected failure is returned, not thrown: the entry point prints the message on
        // stderr and exits 1.
        const suggestion = slug === "" ? "" : ` Did you mean "${slug}"?`;
        return { ok: false, message: `Not a Slug: "${args.text}".${suggestion}` };
      }),
);
