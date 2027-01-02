export const VERIFICATION_LABELS = [
  "VERIFIED_QUOTE",
  "VERIFIED_SOURCE",
  "UNVERIFIED",
  "UNSUPPORTED",
  "FABRICATED",
] as const;

export type VerificationLabel = (typeof VERIFICATION_LABELS)[number];

export type LabelCheck =
  | { status: "valid"; label: VerificationLabel }
  | { status: "missing" };

/**
 * Validate a claim's verification label before rendering (docs/design.md §7.3).
 * Never coerces missing/null/empty/unknown labels to VERIFIED_* or UNVERIFIED.
 */
export function classifyVerificationLabel(raw: unknown): LabelCheck {
  if (typeof raw !== "string") return { status: "missing" };
  const trimmed = raw.trim();
  if (!trimmed) return { status: "missing" };
  if ((VERIFICATION_LABELS as readonly string[]).includes(trimmed)) {
    return { status: "valid", label: trimmed as VerificationLabel };
  }
  return { status: "missing" };
}

/** Normalize text to Unicode NFC while preserving Vietnamese diacritics. */
export function toNFC(text: string): string {
  return text.normalize("NFC");
}

function decodeHtmlEntities(input: string): string {
  if (typeof document !== "undefined") {
    const el = document.createElement("textarea");
    el.innerHTML = input;
    return el.value;
  }
  return input
    .replace(/&colon;/gi, ":")
    .replace(/&amp;/gi, "&")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/**
 * Sanitize URLs per docs/design.md §7.4.
 * Only allows absolute http:, https:, and mailto: URLs after entity decoding.
 * Blocks javascript:, data:, relative paths, and malformed URLs.
 */
export function sanitizeUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const decoded = decodeHtmlEntities(rawUrl).trim();
  if (!decoded) return null;
  // Strip ASCII control chars/whitespace used in protocol obfuscation.
  const cleaned = Array.from(decoded, (char) => {
    const code = char.charCodeAt(0);
    return code <= 32 || code === 127 ? "" : char;
  }).join("");
  try {
    const parsed = new URL(cleaned);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

export interface ClaimSummary {
  total: number;
  verifiedCount: number;
  missingCount: number;
  coverageRatio: number;
}

export function summarizeClaims(labels: readonly unknown[]): ClaimSummary {
  let missingCount = 0;
  let validCount = 0;
  for (const raw of labels) {
    const check = classifyVerificationLabel(raw);
    if (check.status === "missing") {
      missingCount += 1;
    } else {
      validCount += 1;
    }
  }
  const total = labels.length;
  return {
    total,
    verifiedCount: validCount,
    missingCount,
    coverageRatio: total === 0 ? 1 : validCount / total,
  };
}

if (import.meta.vitest) {
  it("filters ASCII controls before checking the URL protocol", () => {
    expect(sanitizeUrl("java\u0000script&colon;alert(1)")).toBeNull();
    expect(sanitizeUrl("ht\ttps://example.org/")).toBe("https://example.org/");
    expect(sanitizeUrl("data:text/html,example")).toBeNull();
  });
}
