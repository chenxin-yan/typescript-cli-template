import { z } from "zod";

/** The text argument of `slug check`: any text, which may or may not be a Slug already. */
export const slugCandidate = z.string().min(1, { error: "must not be empty" });
