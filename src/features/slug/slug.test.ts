import { describe, expect, it } from "vitest";
import { slugOf } from "./slug.ts";

describe("slugOf", () => {
  it("joins runs of letters and digits with single hyphens, in lowercase", () => {
    expect(slugOf("  Release 2: What's New?  ")).toBe("release-2-what-s-new");
  });

  it("drops accents", () => {
    expect(slugOf("Crème brûlée")).toBe("creme-brulee");
  });

  it("is empty when the text holds no letter or digit", () => {
    expect(slugOf("?!")).toBe("");
  });

  it("cuts to the maximum length", () => {
    expect(slugOf("The Quick Brown Fox", { maxLength: 12 })).toBe("the-quick-br");
  });

  it("leaves no hyphen at the end of a cut Slug", () => {
    expect(slugOf("The Quick Brown Fox", { maxLength: 4 })).toBe("the");
  });
});
