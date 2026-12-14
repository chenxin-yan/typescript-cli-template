import { defineConfig } from "vitest/config";

const exclude = ["node_modules/**", ".claude/worktrees/**"];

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
          exclude,
        },
      },
    ],
  },
});
