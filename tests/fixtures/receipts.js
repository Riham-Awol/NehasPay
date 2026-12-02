import { execFile } from "node:child_process";
import { randomInt } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { PDFDocument, PDFName, PDFString, StandardFonts } from "pdf-lib";
import sharp from "sharp";

const run = promisify(execFile);

// Characters Tesseract rarely confuses (no O/0, I/1, S/5, B/8, Z/2).
const SAFE = "ACDEFGHJKMNPQRTUVWXY34679";
const randomRef = (scenario) =>
  `SBX${scenario}${Array.from({ length: 8 }, () => SAFE[randomInt(SAFE.length)]).join("")}`;

/**
 * A sandbox reference that the local OCR engine reads exactly from our
 * fixture layout with at least 70% confidence. OCR accuracy itself is measured
 * separately (see PHASE_5_TEST_REPORT.md); this keeps workflow tests
 * deterministic. OCR output for a given image is deterministic.
 */
export async function readableRef(scenario = "1") {
  for (let i = 0; i < 25; i++) {
    const ref = randomRef(scenario);
    const png = await pdfToPng(await makeReceiptPdf(receiptLines({ reference: ref })), "200");
    const tsv = await new Promise((resolve, reject) => {
      const child = execFile(
        "tesseract",
        ["stdin", "stdout", "-l", "eng", "--psm", "4", "tsv"],
        (err, out) => (err ? reject(err) : resolve(out)),
      );
      child.stdin.end(png);
    });
    const row = tsv
      .split("\n")
      .map((l) => l.split("\t"))
      .find((c) => c[11] === ref);
    if (row && Number(row[10]) >= 70) return ref;
  }
  throw new Error("could not find an OCR-readable reference");
}

export const sandboxRef = (scenario = "1") => randomRef(scenario);

export function receiptLines({
  reference,
  amount = "1,500.00",
  currency = "ETB",
  provider = "PaySure Sandbox",
  date = "01/12/2026",
  time = "14:32",
} = {}) {
  return [
    provider,
    "Payment Receipt",
    `Transaction ID: ${reference}`,
    `Amount: ${currency} ${amount}`,
    `Service fee: ${currency} 0.00`,
    `Date: ${date}`,
    `Time: ${time}`,
    "From: Abebe Kebede",
    "To: Merkato Traders",
    "Status: Completed",
  ];
}

/** A text PDF receipt (A5-ish), optionally with extra pages. */
export async function makeReceiptPdf(lines, { pages = 1, mutate } = {}) {
  const doc = await PDFDocument.create();
  // Monospace, like most POS / bank receipts. (Tesseract misreads 1/l/I in
  // proportional fonts — such receipts correctly fall into NEEDS_REVIEW.)
  const font = await doc.embedFont(StandardFonts.Courier);
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([420, 595]);
    lines.forEach((text, i) => page.drawText(text, { x: 40, y: 540 - i * 30, size: 15, font }));
  }
  if (mutate) await mutate(doc);
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

export async function pdfToPng(pdf, dpi = "150") {
  const dir = await mkdtemp(path.join(os.tmpdir(), "fixture-"));
  try {
    await writeFile(path.join(dir, "r.pdf"), pdf);
    await run("pdftoppm", [
      "-r",
      dpi,
      "-png",
      "-singlefile",
      path.join(dir, "r.pdf"),
      path.join(dir, "r"),
    ]);
    return await readFile(path.join(dir, "r.png"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function receiptPng(lines) {
  return pdfToPng(await makeReceiptPdf(lines), "200");
}

/** JPEG with EXIF (incl. GPS-like metadata) to prove it is stripped. */
export async function receiptJpegWithExif(lines) {
  return sharp(await receiptPng(lines))
    .jpeg({ quality: 92 })
    .withMetadata({
      exif: { IFD0: { Make: "PaySureTestCam", Copyright: "secret-location-37.7749N" } },
    })
    .toBuffer();
}

/** Blank page with a unique invisible-ish pixel so each call has a distinct hash. */
export const blankPng = () =>
  sharp({ create: { width: 800, height: 1000, channels: 3, background: "#ffffff" } })
    .composite([
      {
        input: {
          create: {
            width: 1,
            height: 1,
            channels: 3,
            background: { r: 250, g: 250, b: randomInt(200, 250) },
          },
        },
        left: randomInt(0, 799),
        top: randomInt(0, 999),
      },
    ])
    .png()
    .toBuffer();

export const EICAR = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

export async function pdfWithJavaScript(lines) {
  return makeReceiptPdf(lines, {
    mutate: (doc) => {
      const action = doc.context.obj({
        Type: "Action",
        S: "JavaScript",
        JS: PDFString.of("app.alert('x')"),
      });
      doc.catalog.set(PDFName.of("OpenAction"), doc.context.register(action));
    },
  });
}

export async function pdfWithAttachment(lines) {
  return makeReceiptPdf(lines, {
    mutate: (doc) =>
      doc.attach(Buffer.from("MZ fake exe"), "invoice.exe", {
        mimeType: "application/octet-stream",
      }),
  });
}

/** Valid PDF that carries the EICAR test string in a content comment. */
export async function pdfWithEicar(lines) {
  const pdf = await makeReceiptPdf(lines);
  return Buffer.concat([pdf, Buffer.from(`\n% ${EICAR}\n`, "latin1")]);
}

/** Marks a classic-trailer PDF as encrypted. */
export async function encryptedPdf(lines) {
  const raw = (await makeReceiptPdf(lines)).toString("latin1");
  return Buffer.from(
    raw.replace(
      "trailer\n<<",
      "trailer\n<<\n/Encrypt << /Filter /Standard /V 1 /R 2 /O (x) /U (y) /P -4 >>",
    ),
    "latin1",
  );
}
