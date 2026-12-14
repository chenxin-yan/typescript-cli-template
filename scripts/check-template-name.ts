// The Template-name guard: `node scripts/check-template-name.ts`, run by CI in every repository but
// the CLI Template. Exits 1, naming each file and line, while a tracked file still names the
// Template. Needs only Node and git.
import { spawnSync } from "node:child_process";
import { KEEPS_TEMPLATE_NAME, TEMPLATE_NAME } from "./setup.ts";

const result = spawnSync(
  "git",
  [
    "grep",
    "-n",
    "-I",
    "-F",
    TEMPLATE_NAME,
    "--",
    ".",
    ...KEEPS_TEMPLATE_NAME.map((path) => `:!${path}`),
  ],
  { encoding: "utf8" },
);
if (result.status === 0) {
  process.stderr.write(result.stdout);
  console.error(
    `\nThe Template name "${TEMPLATE_NAME}" is still present. Run 'pnpm init:project <name>' and commit the result.`,
  );
  process.exit(1);
}
if (result.status !== 1) {
  console.error(result.stderr || "git grep failed.");
  process.exit(1);
}
