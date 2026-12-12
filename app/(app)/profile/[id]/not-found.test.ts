import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import ProfileNotFound, { metadata } from "./not-found";

describe("profile not found page", () => {
  const html = renderToStaticMarkup(createElement(ProfileNotFound));

  it("says the profile wasn't found", () => {
    expect(html).toContain("Profile not found");
  });

  it("links back to matches", () => {
    expect(html).toMatch(/<a[^>]*href="\/matches"[^>]*>Back to matches<\/a>/);
  });

  it("sets the page title", () => {
    expect(metadata.title).toBe("Profile not found · CUNY Buddies");
  });
});