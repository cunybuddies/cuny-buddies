import { describe, expect, it } from "vitest";
import { safeWebUrl } from "@/lib/profile";

describe("safeWebUrl", () => {
  it("accepts http(s) links and adds https:// when missing", () => {
    expect(safeWebUrl("https://instagram.com/maya")).toBe("https://instagram.com/maya");
    expect(safeWebUrl(" instagram.com/maya ")).toBe("https://instagram.com/maya");
    expect(safeWebUrl("instagram.com:8080/x")).toBe("https://instagram.com:8080/x");
    expect(safeWebUrl("http://linkedin.com/in/x")).toBe("http://linkedin.com/in/x");
  });

  it("rejects script, data, and other non-web links, and bare words", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "mailto:a@b.co", "ftp://x.com", "maya", ""]) {
      expect(safeWebUrl(bad)).toBeNull();
    }
  });
});
