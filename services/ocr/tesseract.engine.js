import { spawn } from "node:child_process";

/**
 * Local OCR with the Tesseract CLI (`apt install tesseract-ocr`). Uses TSV
 * output for per-word confidence. The image is piped via stdin — no temp files.
 */
export function createTesseractEngine({ binary = "tesseract", timeoutMs = 60_000 } = {}) {
  return {
    name: "tesseract",
    recognize(image) {
      return new Promise((resolve, reject) => {
        const child = spawn(binary, ["stdin", "stdout", "-l", "eng", "--psm", "4", "tsv"], {
          stdio: ["pipe", "pipe", "pipe"],
        });
        let out = "";
        let err = "";
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          reject(new Error("OCR timed out"));
        }, timeoutMs);
        child.stdout.on("data", (d) => (out += d));
        child.stderr.on("data", (d) => (err += d));
        child.on("error", (e) => {
          clearTimeout(timer);
          reject(new Error(`OCR engine unavailable: ${e.message}`));
        });
        child.on("close", (code) => {
          clearTimeout(timer);
          if (code !== 0) return reject(new Error(`OCR failed (${code}): ${err.slice(0, 200)}`));
          resolve(parseTesseractTsv(out));
        });
        child.stdin.on("error", () => {});
        child.stdin.end(image);
      });
    },
  };
}

/** Parses Tesseract TSV into lines of words with 0..1 confidence. */
export function parseTesseractTsv(tsv) {
  const lines = new Map();
  for (const row of tsv.split("\n").slice(1)) {
    const cols = row.split("\t");
    if (cols.length < 12 || cols[0] !== "5") continue; // level 5 = word
    const text = cols.slice(11).join("\t").trim();
    const conf = Number(cols[10]);
    if (!text || conf < 0) continue;
    const key = `${cols[1]}-${cols[2]}-${cols[3]}-${cols[4]}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push({ text, confidence: Math.max(0, Math.min(1, conf / 100)) });
  }
  return toResult([...lines.values()]);
}

export function toResult(lineWords) {
  const lines = lineWords
    .filter((w) => w.length)
    .map((words) => ({ text: words.map((w) => w.text).join(" "), words }));
  const all = lines.flatMap((l) => l.words);
  const weight = all.reduce((n, w) => n + w.text.length, 0);
  const confidence = weight
    ? all.reduce((n, w) => n + w.confidence * w.text.length, 0) / weight
    : 0;
  return { text: lines.map((l) => l.text).join("\n"), lines, confidence };
}
