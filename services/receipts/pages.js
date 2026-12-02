import "server-only";
import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { env } from "@/lib/env";

const run = promisify(execFile);

/**
 * Converts a validated receipt into normalised PNG page images used for both
 * OCR and preview. Re-encoding drops EXIF/GPS metadata and anything appended
 * to the original file; PDFs are rasterised so the browser never renders the
 * uploaded PDF itself.
 */

const MAX_EDGE = 2200;

async function normalize(buffer) {
  return sharp(buffer, { limitInputPixels: env.RECEIPT_MAX_PIXELS })
    .rotate() // honour EXIF orientation, then metadata is discarded
    .resize({ width: MAX_EDGE, height: MAX_EDGE, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function rasterizePdf(buffer, pageCount) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "paysure-pdf-"));
  try {
    const input = path.join(dir, "in.pdf");
    await writeFile(input, buffer, { mode: 0o600 });
    await run(
      env.PDFTOPPM_PATH,
      ["-r", "200", "-png", "-f", "1", "-l", String(pageCount), input, path.join(dir, "page")],
      {
        timeout: 30_000,
        maxBuffer: 1024 * 1024,
      },
    );
    const files = (await readdir(dir))
      .filter((f) => f.startsWith("page") && f.endsWith(".png"))
      .sort();
    if (files.length === 0) throw new Error("PDF rendered no pages");
    return Promise.all(files.map(async (f) => normalize(await readFile(path.join(dir, f)))));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** @returns {Promise<Buffer[]>} one PNG per page */
export async function renderPages(buffer, { mimeType, pageCount }) {
  if (mimeType === "application/pdf") return rasterizePdf(buffer, pageCount);
  return [await normalize(buffer)];
}
