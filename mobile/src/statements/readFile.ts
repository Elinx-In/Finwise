/** Turns an uploaded statement file (PDF, XLS/XLSX, CSV) into transactions, on the phone. */
import { detectBank, detectCurrency, parseLooseLines, parseRows, pdfPagesToRows, toLines, type Cell, type ParsedTxn, type PdfItem } from "./parseStatement";

export interface ReadResult {
  txns: ParsedTxn[];
  bank: string | null;
  /** Null when the file doesn't say. */
  currency: string | null;
}

export class PasswordNeeded extends Error {
  constructor(public wrong: boolean) {
    super(wrong ? "Wrong password" : "Password needed");
  }
}

const isPdf = (f: File) => /\.pdf$/i.test(f.name) || f.type === "application/pdf";

async function readPdf(data: ArrayBuffer, password?: string): Promise<{ pages: PdfItem[][]; text: string }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")).default;
  }
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data), password, verbosity: 0 }).promise;
  } catch (e) {
    if ((e as { name?: string }).name === "PasswordException") throw new PasswordNeeded(!!password);
    throw e;
  }
  const pages: PdfItem[][] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    pages.push(
      content.items
        .filter((i): i is typeof i & { str: string; transform: number[]; width: number } => "str" in i)
        .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5], w: i.width })),
    );
  }
  await doc.destroy();
  const text = pages.map((pg) => toLines(pg).map((l) => l.map((i) => i.str).join(" ")).join("\n")).join("\n");
  return { pages, text };
}

async function readSheet(data: ArrayBuffer, plainText: boolean): Promise<{ rows: Cell[][]; text: string }> {
  const XLSX = await import("xlsx");
  // CSV: keep cells as text, or "02/12/26" would be read as 12 Feb (US order) instead of 2 Dec.
  const wb = XLSX.read(new Uint8Array(data), { type: "array", cellDates: true, dense: true, raw: plainText });
  const rows: Cell[][] = [];
  for (const name of wb.SheetNames) {
    rows.push(...XLSX.utils.sheet_to_json<Cell[]>(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }));
  }
  const text = rows.slice(0, 60).map((r) => r.filter((c) => c != null).join(" ")).join("\n");
  return { rows, text };
}

export async function readStatement(file: File, password?: string): Promise<ReadResult> {
  const data = await file.arrayBuffer();
  if (isPdf(file)) {
    const { pages, text } = await readPdf(data, password);
    let txns = parseRows(pdfPagesToRows(pages));
    if (!txns.length) txns = parseLooseLines(text.split("\n"));
    return { txns, bank: detectBank(text, file.name), currency: detectCurrency(text) };
  }
  const { rows, text } = await readSheet(data, /\.(csv|txt)$/i.test(file.name) || /csv|text\/plain/.test(file.type));
  return { txns: parseRows(rows), bank: detectBank(text, file.name), currency: detectCurrency(text) };
}
