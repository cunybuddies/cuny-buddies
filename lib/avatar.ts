// Profile photo rules shared by the upload API and the browser.

// The browser shrinks photos to AVATAR_SIZE square before upload (about
// 20–40 KB), so this limit only stops oversized uploads sent another way.
export const AVATAR_SIZE = 256;
export const MAX_AVATAR_BYTES = 200_000;

export type AvatarType = "image/jpeg" | "image/png" | "image/webp";
export const AVATAR_TYPES: AvatarType[] = ["image/jpeg", "image/png", "image/webp"];

const startsWith = (bytes: Uint8Array, at: number, expected: number[] | string) => {
  const want = typeof expected === "string" ? [...expected].map((c) => c.charCodeAt(0)) : expected;
  return bytes.length >= at + want.length && want.every((b, i) => bytes[at + i] === b);
};

// The image type from the file's first bytes, or null. The type the browser
// sends is not trusted: an SVG or HTML file named .jpg must not be served.
export function imageType(bytes: Uint8Array): AvatarType | null {
  if (startsWith(bytes, 0, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP")) return "image/webp";
  return null;
}
