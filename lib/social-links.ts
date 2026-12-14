import type { SocialLink } from "@/lib/types";

// A social link as a safe web address, or null if it isn't one. Only http and
// https are allowed, so a saved link can never run script (javascript:) or
// embed content (data:) when another student opens it. A link typed without
// a scheme ("instagram.com/maya") gets https:// added.
export function normalizeSocialUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(value);
  let url: URL;
  try {
    url = new URL(hasScheme ? value : `https://${value}`);
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  // A real site has a dot in its host name ("instagram.com", not "maya").
  if (!url.hostname.includes(".")) return null;
  return url.href;
}

// Parses the profile editor's "Label, URL" lines. Blank lines are skipped;
// every other line either becomes a link or produces an error naming it.
export function parseSocialLines(text: string): {
  links: SocialLink[];
  errors: string[];
} {
  const links: SocialLink[] = [];
  const errors: string[] = [];

  text.split("\n").forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) return;
    const lineNo = index + 1;

    const [rawLabel, ...rest] = line.split(",");
    const label = rawLabel.trim();
    const rawUrl = rest.join(",").trim();

    if (!label || !rawUrl) {
      errors.push(`Line ${lineNo}: write it as "Label, URL".`);
      return;
    }
    const url = normalizeSocialUrl(rawUrl);
    if (!url) {
      errors.push(
        `Line ${lineNo} (${label}): use a web link, like https://instagram.com/yourname.`,
      );
      return;
    }
    links.push({ label, url });
  });

  return { links, errors };
}