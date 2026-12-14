import { describe, expect, it } from "vitest";
import { parseManifest } from "./manifest.ts";

const commit = "d7e7ef92909adb5f1110e43475dced49d4397f3e";

function manifestText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    repository: "loganhuskins/typescript-app-template",
    commit,
    paths: ["mise.toml", "docs/agents/"],
    ...overrides,
  });
}

describe("parseManifest", () => {
  it("reads the repository, the commit and the paths", () => {
    expect(parseManifest(manifestText())).toEqual({
      ok: true,
      manifest: {
        repository: "loganhuskins/typescript-app-template",
        commit,
        paths: ["mise.toml", "docs/agents/"],
      },
    });
  });

  it("rejects text that is not JSON", () => {
    const result = parseManifest("not json");
    expect(result.ok).toBe(false);
  });

  it.each([
    ["a missing repository", { repository: undefined }],
    ["a repository that is not owner/name", { repository: "typescript-app-template" }],
    ["a missing commit", { commit: undefined }],
    ["an abbreviated commit", { commit: "d7e7ef9" }],
    ["no paths", { paths: [] }],
    ["paths that are not strings", { paths: [1] }],
    ["an absolute path", { paths: ["/etc/passwd"] }],
    ["a path that leaves the repository", { paths: ["../secrets"] }],
    ["a duplicate path", { paths: ["mise.toml", "mise.toml"] }],
  ])("rejects %s", (_name, overrides) => {
    expect(parseManifest(manifestText(overrides)).ok).toBe(false);
  });

  it("rejects a manifest that is not an object", () => {
    expect(parseManifest("[]").ok).toBe(false);
  });

  it("names the field that is wrong", () => {
    const result = parseManifest(manifestText({ commit: "abc" }));
    expect(result.ok ? "" : result.message).toContain("commit");
  });
});
