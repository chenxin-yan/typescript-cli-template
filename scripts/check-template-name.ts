// The Template-name guard: `node scripts/check-template-name.ts`, run by CI in every repository but
// the CLI Template. Exits 1, naming each file and line, while a tracked file still names the
// Template. Needs only Node and git.
import { spawnSync } from "node:child_process";
import { mayNameTemplate, TEMPLATE_NAME } from "./setup.ts";

const result = spawnSync("git", ["grep", "-n", "-I", "-F", TEMPLATE_NAME, "--", "."], {
  encoding: "utf8",
});
if (result.status !== 0 && result.status !== 1) {
  console.error(result.stderr || "git grep failed.");
  process.exit(1);
}
// Each match is `path:line:text`; drop the ones that may name the Template.
const found = result.stdout.split("\n").filter((match) => {
  const [path = "", , ...text] = match.split(":");
  return match !== "" && !mayNameTemplate(path, text.join(":"));
});
if (found.length > 0) {
  process.stderr.write(`${found.join("\n")}\n`);
  console.error(
    `\nThe Template name "${TEMPLATE_NAME}" is still present. Run 'pnpm init:project <name>' and commit the result.`,
  );
  process.exit(1);
}
