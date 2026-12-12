import { describe, expect, it } from "vitest";
import { normalizeSocialUrl, parseSocialLines } from "@/lib/social-links";

describe("normalizeSocialUrl", () => {
  it("accepts http and https links", () => {
    expect(normalizeSocialUrl("https://instagram.com/maya")).toBe(
      "https://instagram.com/maya",
    );
    expect(normalizeSocialUrl("http://example.com/me")).toBe(
      "http://example.com/me",
    );
  });

  it("adds https:// to a link typed without a scheme", () => {
    expect(normalizeSocialUrl("  github.com/maya ")).toBe(
      "https://github.com/maya",
    );
  });

  it("rejects links that could run or embed content", () => {
    expect(normalizeSocialUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSocialUrl("JavaScript:alert(1)")).toBeNull();
    expect(normalizeSocialUrl("data:text/html,<script>x</script>")).toBeNull();
    expect(normalizeSocialUrl("ftp://example.com/file")).toBeNull();
  });

  it("rejects blanks and text that isn't a site", () => {
    expect(normalizeSocialUrl("")).toBeNull();
    expect(normalizeSocialUrl("   ")).toBeNull();
    expect(normalizeSocialUrl("maya")).toBeNull();
    expect(normalizeSocialUrl("https://not a site")).toBeNull();
  });
});

describe("parseSocialLines", () => {
  it("parses valid lines and skips blank ones", () => {
    expect(
      parseSocialLines(
        "Instagram, https://instagram.com/maya\n\nGitHub, github.com/maya",
      ),
    ).toEqual({
      links: [
        { label: "Instagram", url: "https://instagram.com/maya" },
        { label: "GitHub", url: "https://github.com/maya" },
      ],
      errors: [],
    });
  });

  it("keeps commas that are part of the URL", () => {
    expect(
      parseSocialLines("Site, https://example.com/a,b").links[0].url,
    ).toBe("https://example.com/a,b");
  });

  it("reports unsafe links and malformed lines by line number", () => {
    const { links, errors } = parseSocialLines(
      "Instagram, https://instagram.com/maya\nBad, javascript:alert(1)\nLinkedIn",
    );
    expect(links).toEqual([
      { label: "Instagram", url: "https://instagram.com/maya" },
    ]);
    expect(errors).toEqual([
      "Line 2 (Bad): use a web link, like https://instagram.com/yourname.",
      'Line 3: write it as "Label, URL".',
    ]);
  });
});