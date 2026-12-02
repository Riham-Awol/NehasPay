import { toResult } from "./tesseract.engine";

/**
 * Google Cloud Vision OCR (DOCUMENT_TEXT_DETECTION) via the REST API.
 * Requires GOOGLE_VISION_API_KEY. Receipt images are sent to Google — make
 * sure this is covered by your privacy policy and data-processing terms.
 */
export function createGoogleVisionEngine({ apiKey, fetchImpl = fetch, timeoutMs = 30_000 }) {
  return {
    name: "google-vision",
    async recognize(image) {
      const res = await fetchImpl(
        `https://vision.googleapis.com/v1/images:annotate?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requests: [
              {
                image: { content: Buffer.from(image).toString("base64") },
                features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
                imageContext: { languageHints: ["en"] },
              },
            ],
          }),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!res.ok) throw new Error(`Cloud Vision request failed (${res.status})`);
      const body = await res.json();
      const response = body.responses?.[0] ?? {};
      if (response.error) throw new Error(`Cloud Vision error: ${response.error.message}`);
      return parseVisionResponse(response);
    },
  };
}

/** Rebuilds lines of words (with confidence) from fullTextAnnotation break markers. */
export function parseVisionResponse(response) {
  const lines = [];
  let current = [];
  for (const page of response.fullTextAnnotation?.pages ?? []) {
    for (const block of page.blocks ?? []) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const word of paragraph.words ?? []) {
          const symbols = word.symbols ?? [];
          current.push({
            text: symbols.map((s) => s.text).join(""),
            confidence: word.confidence ?? 0,
          });
          const brk = symbols.at(-1)?.property?.detectedBreak?.type;
          if (brk === "LINE_BREAK" || brk === "EOL_SURE_SPACE") {
            lines.push(current);
            current = [];
          }
        }
      }
    }
  }
  if (current.length) lines.push(current);
  return toResult(lines);
}
