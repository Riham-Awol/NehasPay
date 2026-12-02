import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { getProviderDefinition } from "@/lib/providers/catalogue";

/**
 * Transaction history report (A4 landscape). Uses the built-in Helvetica
 * fonts, which cover Latin-1 only; other characters are replaced with "?".
 */

const NAVY = rgb(0.06, 0.1, 0.23);
const MUTED = rgb(0.38, 0.42, 0.5);
const LINE = rgb(0.88, 0.9, 0.93);

const latin1 = (s) => String(s ?? "").replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
const dec = (d) => (d == null ? "-" : d.toFixed ? d.toFixed(2) : String(d));
const date = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace("T", " ") : "-");
const match = (v) => (v === true ? "Yes" : v === false ? "No" : "n/a");

const COLUMNS = [
  { label: "Submitted (UTC)", width: 92, value: (r) => date(r.createdAt) },
  { label: "Reference", width: 104, value: (r) => r.transactionReference },
  {
    label: "Provider",
    width: 92,
    value: (r) => getProviderDefinition(r.providerCode)?.name ?? r.providerCode,
  },
  { label: "Status", width: 82, value: (r) => r.status.replace("_", " ") },
  { label: "Expected", width: 66, value: (r) => dec(r.expectedAmount), align: "right" },
  { label: "Confirmed", width: 66, value: (r) => dec(r.actualAmount), align: "right" },
  { label: "Cur.", width: 32, value: (r) => r.currency },
  { label: "Receiver", width: 50, value: (r) => match(r.receiverMatch) },
  { label: "Order ID", width: 108, value: (r) => r.externalOrderId ?? "-" },
  { label: "Env.", width: 46, value: (r) => (r.environment === "SANDBOX" ? "Sandbox" : "Live") },
];

function fit(font, size, text, width) {
  let t = latin1(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > width) t = t.slice(0, -1);
  return `${t}...`;
}

/**
 * @param {{ businessName: string, generatedBy: string, filtersSummary: string, rows: object[], total: number, truncated: boolean }} input
 * @returns {Promise<Uint8Array>}
 */
export async function transactionsToPdf({
  businessName,
  generatedBy,
  filtersSummary,
  rows,
  total,
  truncated,
}) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`PaySure transactions - ${latin1(businessName)}`);
  pdf.setProducer("PaySure");
  pdf.setCreator("PaySure");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const [W, H] = [842, 595];
  const M = 36;
  const ROW = 18;
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ");

  let page;
  let y;
  let pageNo = 0;
  const newPage = () => {
    page = pdf.addPage([W, H]);
    pageNo += 1;
    y = H - M;
    if (pageNo === 1) {
      page.drawText("Transaction verification report", {
        x: M,
        y: y - 16,
        size: 16,
        font: bold,
        color: NAVY,
      });
      y -= 34;
      page.drawText(latin1(`${businessName} · generated ${generatedAt} UTC by ${generatedBy}`), {
        x: M,
        y,
        size: 9,
        font,
        color: MUTED,
      });
      y -= 13;
      page.drawText(
        fit(
          font,
          9,
          `Filters: ${filtersSummary} · ${rows.length} of ${total} transactions${truncated ? " (truncated)" : ""}`,
          W - 2 * M,
        ),
        { x: M, y, size: 9, font, color: MUTED },
      );
      y -= 20;
    }
    let x = M;
    page.drawRectangle({
      x: M,
      y: y - 5,
      width: W - 2 * M,
      height: ROW,
      color: rgb(0.95, 0.96, 0.98),
    });
    for (const c of COLUMNS) {
      page.drawText(c.label, { x: x + 3, y: y + 1, size: 8, font: bold, color: NAVY });
      x += c.width;
    }
    y -= ROW;
  };
  const footer = () =>
    page.drawText(`PaySure · page ${pageNo}`, {
      x: W - M - 70,
      y: 18,
      size: 8,
      font,
      color: MUTED,
    });

  newPage();
  if (rows.length === 0) {
    page.drawText("No transactions match these filters.", {
      x: M,
      y,
      size: 10,
      font,
      color: MUTED,
    });
  }
  for (const r of rows) {
    if (y < M + ROW) {
      footer();
      newPage();
    }
    let x = M;
    for (const c of COLUMNS) {
      const text = fit(font, 8, c.value(r), c.width - 6);
      const tx = c.align === "right" ? x + c.width - 3 - font.widthOfTextAtSize(text, 8) : x + 3;
      page.drawText(text, { x: tx, y: y + 1, size: 8, font, color: NAVY });
      x += c.width;
    }
    page.drawLine({
      start: { x: M, y: y - 5 },
      end: { x: W - M, y: y - 5 },
      thickness: 0.5,
      color: LINE,
    });
    y -= ROW;
  }
  footer();
  return pdf.save();
}
