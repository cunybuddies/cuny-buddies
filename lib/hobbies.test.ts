import { describe, expect, it } from "vitest";
import { sharedHobbies } from "@/lib/hobbies";

describe("sharedHobbies", () => {
  it("returns the hobbies both users list, in the other user's order", () => {
    expect(
      sharedHobbies(
        ["Basketball", "Chess", "Photography"],
        ["Photography", "Cooking", "Basketball"],
      ),
    ).toEqual(["Photography", "Basketball"]);
  });

  it("ignores case and surrounding spaces, keeping the other user's spelling", () => {
    expect(sharedHobbies(["chess "], [" Chess"])).toEqual([" Chess"]);
  });

  it("returns an empty list when nothing overlaps", () => {
    expect(sharedHobbies(["Running"], ["Music"])).toEqual([]);
  });

  it("handles empty lists", () => {
    expect(sharedHobbies([], ["Music"])).toEqual([]);
    expect(sharedHobbies(["Music"], [])).toEqual([]);
  });

  it("skips blank entries and lists a duplicate hobby once", () => {
    expect(sharedHobbies(["", "Chess"], ["", "Chess", "chess"])).toEqual([
      "Chess",
    ]);
  });
});