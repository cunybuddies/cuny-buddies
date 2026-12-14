import { describe, expect, it } from "vitest";
import { imageType } from "@/lib/avatar";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("imageType", () => {
  it("knows JPEG, PNG, and WebP by their first bytes", () => {
    expect(imageType(bytes([0xff, 0xd8, 0xff, 0xe0], "rest"))).toBe("image/jpeg");
    expect(imageType(bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a], "rest"))).toBe("image/png");
    expect(imageType(bytes("RIFF", [1, 2, 3, 4], "WEBPVP8 "))).toBe("image/webp");
  });

  it("rejects anything else, whatever the browser claimed", () => {
    expect(imageType(bytes("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(imageType(bytes("GIF89a"))).toBeNull();
    expect(imageType(bytes("RIFF", [1, 2, 3, 4], "WAVE"))).toBeNull(); // audio, not WebP
    expect(imageType(bytes([0xff, 0xd8]))).toBeNull(); // too short
    expect(imageType(new Uint8Array())).toBeNull();
  });
});
