import { describe, expect, it } from "vitest";
import {
  editPackageJson,
  parseAppName,
  parseSetupRecord,
  removeTemplateOnly,
  renameInText,
  TEMPLATE_NAME,
} from "./setup.ts";

describe("parseAppName", () => {
  it.each(["a", "my-tool", "tool2", "a-b-c-1"])("accepts %s", (name) => {
    expect(parseAppName(name)).toEqual({ ok: true, name });
  });

  it.each([
    "",
    "My-Tool",
    "my_tool",
    "-tool",
    "tool-",
    "my--tool",
    "my tool",
    "../x",
    "x".repeat(101),
  ])("rejects %j with a message that states the rule", (name) => {
    const result = parseAppName(name);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("lowercase letters, digits and single hyphens");
    }
  });
});

describe("renameInText", () => {
  it("replaces the Template name and reports each changed line with its number", () => {
    const text = `# ${TEMPLATE_NAME}\n\nkeep\nrun ${TEMPLATE_NAME} twice ${TEMPLATE_NAME}\n`;
    expect(renameInText(text, "my-tool")).toEqual({
      text: "# my-tool\n\nkeep\nrun my-tool twice my-tool\n",
      changes: [
        { line: 1, before: `# ${TEMPLATE_NAME}`, after: "# my-tool" },
        {
          line: 4,
          before: `run ${TEMPLATE_NAME} twice ${TEMPLATE_NAME}`,
          after: "run my-tool twice my-tool",
        },
      ],
    });
  });

  it("changes nothing in text without the name", () => {
    expect(renameInText("nothing here\n", "my-tool")).toEqual({
      text: "nothing here\n",
      changes: [],
    });
  });
});

describe("removeTemplateOnly", () => {
  it("removes a marked region, markers included, and counts the lines", () => {
    const text = "a\n<!-- template-only:start -->\nx\ny\n<!-- template-only:end -->\nb\n";
    expect(removeTemplateOnly(text)).toEqual({ ok: true, text: "a\nb\n", removed: 4 });
  });

  it("works with the comment syntax of any file", () => {
    const text = "a\n  // template-only:start\n  x\n  // template-only:end\nb\n";
    expect(removeTemplateOnly(text)).toEqual({ ok: true, text: "a\nb\n", removed: 3 });
  });

  it("drops the blank line after a region that sits between two blank lines", () => {
    const text = "a\n\n<!-- template-only:start -->\nx\n<!-- template-only:end -->\n\nb\n";
    expect(removeTemplateOnly(text)).toEqual({ ok: true, text: "a\n\nb\n", removed: 4 });
  });

  it("removes several regions", () => {
    const text =
      "# template-only:start\n# template-only:end\nk\n# template-only:start\nz\n# template-only:end\n";
    expect(removeTemplateOnly(text)).toEqual({ ok: true, text: "k\n", removed: 5 });
  });

  it("leaves text without markers alone", () => {
    expect(removeTemplateOnly("a\nb\n")).toEqual({ ok: true, text: "a\nb\n", removed: 0 });
  });

  it("is an error for an end without a start, a start without an end and a nested start", () => {
    expect(removeTemplateOnly("# template-only:end\n").ok).toBe(false);
    expect(removeTemplateOnly("# template-only:start\nx\n").ok).toBe(false);
    expect(removeTemplateOnly("# template-only:start\n# template-only:start\n").ok).toBe(false);
  });
});

describe("editPackageJson", () => {
  const text = JSON.stringify({
    name: "x",
    scripts: { a: "1", "check:shared": "2", "test:setup": "3", b: "4" },
  });

  it("drops the named scripts, keeps the rest in order and names what it removed", () => {
    const result = editPackageJson(text, ["check:shared", "test:setup", "absent"]);
    expect(result).toEqual({
      ok: true,
      text: `${JSON.stringify({ name: "x", scripts: { a: "1", b: "4" } }, null, 2)}\n`,
      removed: ["check:shared", "test:setup"],
    });
  });

  it("is an error for text that is not a JSON object", () => {
    expect(editPackageJson("nope", []).ok).toBe(false);
    expect(editPackageJson("[]", []).ok).toBe(false);
  });
});

describe("parseSetupRecord", () => {
  it("reads a record", () => {
    expect(parseSetupRecord('{"name":"my-tool"}')).toEqual({ name: "my-tool" });
  });

  it.each(["", "nope", "[]", "null", "{}", '{"name":3}', '{"name":"Bad Name"}'])(
    "rejects %j",
    (text) => {
      expect(parseSetupRecord(text)).toBeNull();
    },
  );
});
