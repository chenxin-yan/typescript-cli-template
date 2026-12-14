import { z } from "zod";
import { slugOf } from "../slug.ts";

/** The text argument of `slug make`: any text a Slug can be made from. */
export const slugText = z
  .string()
  .refine((text) => slugOf(text) !== "", { error: "must contain a letter or a digit" });
