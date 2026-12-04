import { describe, expect, it } from "vitest";

import { findField, functionalAreaNames } from "./fields";

const fields = [
  { referenceName: "Custom.FunctionalArea", name: "Functional Area" },
  { referenceName: "Custom.FunctionalArea_AIES", name: "FunctionalArea_AIES" },
];

describe("functional area field lookup", () => {
  it("matches display or reference names, ignoring case and spaces", () => {
    expect(findField(fields, "functionalarea")).toBe("Custom.FunctionalArea");
    expect(findField(fields, "custom.functionalarea")).toBe("Custom.FunctionalArea");
    expect(findField(fields, "Missing")).toBeNull();
  });

  it("strips quotes from the configured name and falls back to the default", () => {
    expect(functionalAreaNames('"Functional Area"')).toEqual(["Functional Area"]);
    expect(functionalAreaNames("Wrong Name")).toEqual(["Wrong Name", "Functional Area"]);
    expect(functionalAreaNames("")).toEqual(["Functional Area"]);
  });
});
