import "server-only";
import { env } from "@/lib/env";
import { createGoogleVisionEngine } from "./google-vision.engine";
import { createTesseractEngine } from "./tesseract.engine";

/**
 * OCR abstraction. An engine implements:
 *
 *   recognize(pngBuffer) → { text, lines: [{ text, words: [{ text, confidence }] }], confidence }
 *
 * where confidence ∈ [0, 1] describes how sure the engine is that it READ the
 * characters correctly — it says nothing about whether a payment happened.
 */
let override;

export function getOcrEngine() {
  if (override) return override;
  if (env.OCR_ENGINE === "google-vision")
    return createGoogleVisionEngine({ apiKey: env.GOOGLE_VISION_API_KEY });
  return createTesseractEngine({ binary: env.TESSERACT_PATH });
}

/** Test hook. */
export function __setOcrEngineForTests(engine) {
  if (process.env.NODE_ENV !== "test") throw new Error("test-only");
  override = engine ?? undefined;
}
