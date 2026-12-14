import { defineConfig } from "vitest/config";

const exclude = ["node_modules/**", ".claude/worktrees/**"];
const unitExclude = [...exclude, "**/*.integration.test.ts"];
// template-only:start
// Fresh-copy tests are slow: only the setup project runs them.
unitExclude.push("**/*.setup.test.ts");
// template-only:end

export default defineConfig({
  test: {
    // `projects` is Vitest's option name.
    // ast-grep-ignore: glossary-avoided-terms
    projects: [
      {
        test: {
          name: "unit",
          // Matches the hook tests under `.claude/hooks/` as well as the App's own.
          include: ["**/*.test.ts"],
          exclude: unitExclude,
        },
      },
      // template-only:start
      {
        // Slow fresh-copy runs; `pnpm test:setup` only, never `check` or `check:full`.
        test: {
          name: "setup",
          include: ["**/*.setup.test.ts"],
          exclude,
          testTimeout: 30 * 60 * 1000,
        },
      },
      // template-only:end
      {
        // Process-boundary tests: each starts the real command as a subprocess.
        test: {
          name: "integration",
          include: ["**/*.integration.test.ts"],
          exclude,
        },
      },
    ],
  },
});
