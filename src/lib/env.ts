import { z } from "zod";

/**
 * Every environment variable the App reads, and the only place `process.env` is read. A variable
 * a new feature needs is added here, parsed, and passed inward as a typed value.
 */
const envSchema = z
  .object({
    // https://no-color.org: any non-empty value turns colour off; an empty one is ignored.
    NO_COLOR: z.string().optional(),
  })
  .transform(({ NO_COLOR }) => ({ colour: NO_COLOR === undefined || NO_COLOR === "" }));

/** What the environment says: today only whether colour is allowed. */
type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Readonly<Record<string, string | undefined>>): Env {
  return envSchema.parse(source);
}

export const env = parseEnv(process.env);
