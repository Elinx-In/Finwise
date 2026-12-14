/**
 * Reads bank statement tables (Excel/CSV rows, or text lines from a PDF) into transactions.
 * No bank-specific templates: the header row is found by its column names
 * (Date / Narration / Withdrawal / Deposit / Balance ...), so most bank layouts work.
 */
import { findDate, suggestCategory, toNumber } from "../scan/parseReceipt";
import { cleanMerchant } from "../sms/parseSms";

export type Cell = string | number | Date | null | undefined;
export type TxnType = "debit" | "credit";

export interface ParsedTxn {
  date: string;
  description: string;
  merchant: string;
  amount: number;
  type: TxnType;
  category: string;
}

type Col = "date" | "valueDate" | "desc" | "debit" | "credit" | "amount" | "kind" | "balance" | "ref";
export type Columns = Partial<Record<Col, number>>;

const norm = (c: Cell) => (c == null ? "" : c instanceof Date ? c.toISOString() : String(c)).replace(/\s+/g, " ").trim();

function classify(header: string): Col | null {
  const h = header.toLowerCase().replace(/[.()_:]/g, " ").replace(/\s+/g, " ").trim();
  if (!h || h.length > 40) return null;
  if (/balance|\bbal\b/.test(h)) return "balance";
  if (/(dr|debit)\s*\/\s*(cr|credit)|(cr|credit)\s*\/\s*(dr|debit)|^type$|txn type|transaction type/.test(h)) return "kind";
  if (/withdraw|debit|\bdr\b|paid out|money out|spent/.test(h)) return "debit";
  if (/deposit|credit|\bcr\b|paid in|money in|received/.test(h)) return "credit";
  if (/value\s*d(ate|t)/.test(h)) return "valueDate";
  if (/date|\bdt\b/.test(h)) return "date";
  if (/narration|description|particulars|details|remarks|merchant|transaction$|^payee/.test(h)) return "desc";
  if (/amount|\bamt\b|^inr$/.test(h)) return "amount";
  if (/ref|chq|cheque/.test(h)) return "ref";
  return null;
}

/** Returns the column map if this row is a statement header row. */
export function headerColumns(row: Cell[]): Columns | null {
  const cols: Columns = {};
  if (row.some((cell) => toIsoDate(cell))) return null; // a data row, not a header
  row.forEach((cell, i) => {
    const c = classify(norm(cell));
    if (c && cols[c] === undefined) cols[c] = i;
  });
  if (cols.date === undefined && cols.valueDate !== undefined) cols.date = cols.valueDate;
  const hasMoney = cols.debit !== undefined || cols.credit !== undefined || cols.amount !== undefined;
  return cols.date !== undefined && cols.desc !== undefined && hasMoney ? cols : null;
}

type DateOrder = "dmy" | "mdy";
const NUM_DATE = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/;

/** Numeric dates are day-first, unless the file only makes sense month-first (e.g. 12/19/2026). */
export function dateOrder(rows: Cell[][]): DateOrder {
  let dayFirst = false;
  let monthFirst = false;
  for (const row of rows)
    for (const c of row) {
      const m = typeof c === "string" ? c.trim().match(NUM_DATE) : null;
      if (!m) continue;
      if (+m[1] > 12) dayFirst = true;
      if (+m[2] > 12) monthFirst = true;
    }
  return monthFirst && !dayFirst ? "mdy" : "dmy";
}

/** Date order from the table's date columns only, so a "generated on" date elsewhere can't decide it. */
function tableDateOrder(rows: Cell[][]): DateOrder {
  let cols: Columns | null = null;
  const cells: Cell[][] = [];
  for (const row of rows) {
    const h = headerColumns(row);
    if (h) cols = h;
    else if (cols) cells.push([row[cols.date!], cols.valueDate !== undefined ? row[cols.valueDate] : null]);
  }
  return dateOrder(cells);
}

const toIsoDate = (c: Cell, order: DateOrder = "dmy"): string | null => {
  if (c instanceof Date) {
    if (isNaN(c.getTime())) return null;
    // SheetJS dates are local midnight; read the local calendar day.
    return `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, "0")}-${String(c.getDate()).padStart(2, "0")}`;
  }
  if (typeof c === "number") {
    if (c < 30000 || c > 80000) return null; // Excel serial day numbers (1982..2119)
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(c) * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  const s = norm(c);
  if (!s || s.length > 30 || !/\d/.test(s)) return null;
  const m = order === "mdy" ? s.match(NUM_DATE) : null;
  return findDate(m ? `${m[2]}/${m[1]}/${m[3]}` : s);
};

/** "1,234.50", "1,234.50 Dr", "(500.00)", "-500", "₹ 1,23,456.78" -> signed amount info. */
export function parseMoney(c: Cell): { value: number; sign: -1 | 0 | 1 } | null {
  if (typeof c === "number") return Number.isFinite(c) && c !== 0 ? { value: Math.abs(c), sign: c < 0 ? -1 : 0 } : null;
  let s = norm(c);
  if (!s) return null;
  let sign: -1 | 0 | 1 = 0;
  if (/\b(dr|debit)\.?$/i.test(s)) sign = -1;
  else if (/\b(cr|credit)\.?$/i.test(s)) sign = 1;
  s = s.replace(/\b(dr|cr|debit|credit)\.?$/i, "").replace(/inr|rs\.?|₹|€|\$|£|eur|usd/gi, "").trim();
  if (/^\(.*\)$/.test(s)) {
    sign = -1;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    sign = 1;
    s = s.slice(1);
  }
  s = s.trim();
  if (!/^\d[\d,.\s]*$/.test(s)) return null;
  const value = toNumber(s);
  return value ? { value: Math.round(value * 100) / 100, sign } : null;
}

const SKIP_DESC = /^(opening|closing|brought|carried)\s*(balance|forward)|^b\/?f\b|^c\/?f\b|^total\b|statement summary/i;
const FOOTER = /page\s*\d|\bof\s+\d+\b|generated|computer generated|does not require|signature|this is a system|customer care|registered office|www\.|statement of account/i;

// Words that are never the merchant in a bank narration.
const NOISE = new Set(
  "upi dr cr p2a p2m p2p neft imps rtgs nach ach ecs pos ecom mmt bil bill billpay onl int inb ib mb netbanking net banking payment pay paid salary sal txn transfer trf to from by via ref no utr bank ltd limited pvt private india in cms vps vpa mandate autopay si sms debit credit card purchase upiintent collect request sent received ok yesb icic hdfc sbin utib kkbk punb barb cnrb ubin ioba idib indb fdrl ybl okaxis oksbi okicici okhdfcbank paytm apl ibl axl".split(" "),
);

const MONTH_WORD = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*$/i;

/** Picks the counter-party out of narrations like "UPI/DR/4123.../SWIGGY/YESB/swiggy@yesb/Pay". */
export function merchantFromNarration(desc: string): string {
  const d = desc.replace(/\s+/g, " ").trim();
  if (/\batm\b|cash\s*wdl|cash withdrawal|nwd\b|awb\b/i.test(d)) return "ATM withdrawal";
  const parts = d.split(/[\/|]| - |-(?=\S)|:/).map((p) => p.trim()).filter(Boolean);
  for (const p of parts) {
    const raw = p.includes("@") ? p.split("@")[0] : p;
    const letters = (raw.match(/\p{L}/gu) || []).length;
    if (letters < 3 || letters < raw.replace(/\s/g, "").length * 0.5) continue;
    if (/^[a-z]{4}0[a-z0-9]{6}$/i.test(raw)) continue; // IFSC
    const words = raw.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    const useful = words.filter((w) => w.length > 1 && !NOISE.has(w) && !MONTH_WORD.test(w) && !/\d/.test(w));
    if (!useful.length) continue;
    const kept = raw
      .split(/\s+/)
      .map((w) => w.replace(/^[-.,&]+|[-.,&]+$/g, ""))
      .filter((w) => w.length > 1 && !NOISE.has(w.toLowerCase()) && !MONTH_WORD.test(w) && !/\d{4,}/.test(w) && !/^[x*]+\d+$/i.test(w))
      .join(" ");
    const m = cleanMerchant(kept.slice(0, 40));
    if (m) return m;
  }
  return cleanMerchant(d.slice(0, 40)) || "Unknown";
}

// Statement-only categories (money movements a bill or SMS rarely shows).
const STATEMENT_RULES: [RegExp, string][] = [
  [/\batm\b|cash\s*wdl|cash withdrawal|atm withdrawal/i, "Cash Withdrawal"],
  [/\bemi\b|loan|ach\s*d|nach|bajaj\s*fin|home\s*fin/i, "Loans & EMI"],
  [/credit\s*card|card\s*payment|cc\s*payment|billdesk.*card|cred\b/i, "Card Payment"],
  [/insurance|\blic\b|policy|premium|hdfc\s*life|icici\s*pru|star\s*health/i, "Insurance"],
  [/mutual\s*fund|\bsip\b|zerodha|groww|upstox|nps\b|ppf\b|\brd\b|fixed\s*deposit|\bfd\b/i, "Investments"],
  [/\brent\b/i, "Rent"],
];
const CREDIT_RULES: [RegExp, string][] = [
  [/salary|sal\b|payroll/i, "Salary"],
  [/refund|reversal|cashback|chargeback/i, "Refunds"],
  [/interest|int\.?\s*pd|int\s*credit/i, "Interest"],
];
const PERSONAL_TRANSFER = /\b(neft|imps|rtgs|p2a|p2p)\b/i;

export function categorize(desc: string, merchant: string, type: TxnType): string {
  if (type === "credit") {
    for (const [re, cat] of CREDIT_RULES) if (re.test(desc)) return cat;
    return PERSONAL_TRANSFER.test(desc) || /upi/i.test(desc) ? "Transfers In" : "Income";
  }
  for (const [re, cat] of STATEMENT_RULES) if (re.test(desc)) return cat;
  const cat = suggestCategory(merchant, desc);
  if (cat) return cat;
  return PERSONAL_TRANSFER.test(desc) ? "Transfers" : "Other";
}

interface RowState {
  cols: Columns | null;
  /** Running balances in row order, and the rows whose direction comes from the balance change. */
  balances: number[];
  byBalance: { txn: ParsedTxn; idx: number }[];
  order: DateOrder;
  last: ParsedTxn | null;
  /** Unsigned amounts in a single amount column; they are credits if that column also has negative (debit) amounts. */
  unsigned: ParsedTxn[];
  sawNegative: boolean;
}

function txnFromRow(row: Cell[], st: RowState): ParsedTxn | "continuation" | null {
  const cols = st.cols!;
  const date = toIsoDate(row[cols.date!], st.order) ?? (cols.valueDate !== undefined ? toIsoDate(row[cols.valueDate], st.order) : null);
  const desc = norm(row[cols.desc!]);
  const bal = cols.balance !== undefined ? parseMoney(row[cols.balance]) : null;
  const balance = bal ? bal.value * (bal.sign === -1 ? -1 : 1) : null;
  if (!date) {
    const moneyCells = [cols.debit, cols.credit, cols.amount].some((i) => i !== undefined && parseMoney(row[i]));
    return desc && !moneyCells ? "continuation" : null;
  }
  if (SKIP_DESC.test(desc)) {
    // B/F and C/F rows at page breaks repeat the neighbouring balance; keeping the repeat would look like a zero change.
    if (balance !== null && st.balances[st.balances.length - 1] !== balance) st.balances.push(balance);
    return null;
  }
  let amount = 0;
  let type: TxnType | null = null;
  let unsigned = false;
  let fromBalance = false;
  const dr = cols.debit !== undefined ? parseMoney(row[cols.debit]) : null;
  const cr = cols.credit !== undefined ? parseMoney(row[cols.credit]) : null;
  if (dr && (!cr || cols.debit !== cols.credit)) {
    amount = dr.value;
    type = dr.sign === 1 ? "credit" : "debit";
  } else if (cr) {
    amount = cr.value;
    type = cr.sign === -1 ? "debit" : "credit";
  } else if (cols.amount !== undefined) {
    const a = parseMoney(row[cols.amount]);
    if (!a) return null;
    amount = a.value;
    const kind = cols.kind !== undefined ? norm(row[cols.kind]).toLowerCase() : "";
    if (/^(dr|d|debit|withdrawal)/.test(kind)) type = "debit";
    else if (/^(cr|c|credit|deposit)/.test(kind)) type = "credit";
    else if (a.sign) {
      type = a.sign < 0 ? "debit" : "credit";
      if (a.sign < 0) st.sawNegative = true;
    } else if (balance !== null) {
      type = "debit";
      fromBalance = true;
    } else {
      type = "debit";
      unsigned = true;
    }
  }
  if (!type || !amount) return null;
  if (balance !== null) st.balances.push(balance);
  const description = desc || "(no description)";
  const merchant = merchantFromNarration(description);
  const txn: ParsedTxn = { date, description, merchant, amount, type, category: categorize(description, merchant, type) };
  if (unsigned) st.unsigned.push(txn);
  if (fromBalance) st.byBalance.push({ txn, idx: st.balances.length - 1 });
  return txn;
}

/** Rows from a spreadsheet/CSV, or column-aligned PDF lines. Header rows may repeat (one per page). */
export function parseRows(rows: Cell[][]): ParsedTxn[] {
  const out: ParsedTxn[] = [];
  const st: RowState = { cols: null, balances: [], byBalance: [], order: tableDateOrder(rows), last: null, unsigned: [], sawNegative: false };
  for (const row of rows) {
    const h = headerColumns(row);
    if (h) {
      st.cols = h;
      st.last = null;
      continue;
    }
    if (!st.cols) continue;
    const r = txnFromRow(row, st);
    if (r === "continuation") {
      const extra = norm(row[st.cols.desc!]);
      if (st.last && !FOOTER.test(extra) && st.last.description.length < 200) {
        st.last.description = `${st.last.description} ${extra}`.trim();
        st.last.merchant = merchantFromNarration(st.last.description);
        st.last.category = categorize(st.last.description, st.last.merchant, st.last.type);
      } else st.last = null;
      continue;
    }
    st.last = r;
    if (r) out.push(r);
  }
  // The balance before a row is the previous row's, or the next row's when the statement lists newest first.
  // Judge the order from neighbouring rows, so worksheets listed newest month first but each sorted oldest first stay oldest-first.
  let down = 0;
  for (let i = 1; i < out.length; i++) down += out[i].date < out[i - 1].date ? 1 : out[i].date > out[i - 1].date ? -1 : 0;
  const newestFirst = down > 0;
  for (const { txn, idx } of st.byBalance) {
    const before = st.balances[newestFirst ? idx + 1 : idx - 1];
    if (before === undefined) {
      st.unsigned.push(txn);
      continue;
    }
    txn.type = st.balances[idx] < before ? "debit" : "credit";
    txn.category = categorize(txn.description, txn.merchant, txn.type);
  }
  if (st.sawNegative) {
    for (const t of st.unsigned) {
      t.type = "credit";
      t.category = categorize(t.description, t.merchant, "credit");
    }
  }
  return out;
}

/** A piece of text on a PDF page, as returned by pdf.js (x from the left, y from the bottom). */
export interface PdfItem {
  str: string;
  x: number;
  y: number;
  w: number;
}

/** Groups PDF text pieces into lines (top to bottom), each sorted left to right. */
export function toLines(items: PdfItem[]): PdfItem[][] {
  const sorted = items.filter((i) => i.str.trim()).sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: PdfItem[][] = [];
  for (const it of sorted) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line[0].y - it.y) <= 3) line.push(it);
    else lines.push([it]);
  }
  return lines.map((l) => l.sort((a, b) => a.x - b.x));
}

/**
 * Turns PDF pages into table rows: the header line on a page fixes the column positions,
 * then every later piece of text is put in the nearest column. Pages without their own
 * header reuse the previous page's columns.
 */
export function pdfPagesToRows(pages: PdfItem[][]): Cell[][] {
  const rows: Cell[][] = [];
  let anchors: { l: number; r: number; c: number }[] | null = null;
  for (const page of pages) {
    for (const line of toLines(page)) {
      const texts = line.map((i) => i.str.trim());
      if (headerColumns(texts)) {
        anchors = line.map((i) => ({ l: i.x, r: i.x + i.w, c: i.x + i.w / 2 }));
        rows.push(texts);
        continue;
      }
      if (!anchors) continue;
      const cells: string[] = anchors.map(() => "");
      for (const it of line) {
        let best = 0;
        let bestD = Infinity;
        anchors.forEach((a, k) => {
          if (it.x <= a.r && it.x + it.w >= a.l) {
            const overlap = Math.min(it.x + it.w, a.r) - Math.max(it.x, a.l);
            if (-overlap < bestD) {
              bestD = -overlap;
              best = k;
            }
            return;
          }
          const d = Math.min(Math.abs(it.x + it.w / 2 - a.c), Math.abs(it.x + it.w - a.r), Math.abs(it.x - a.l));
          if (bestD >= 0 && d < bestD) {
            bestD = d;
            best = k;
          }
        });
        cells[best] = `${cells[best]} ${it.str}`.trim();
      }
      rows.push(cells);
    }
  }
  return rows;
}

/**
 * Fallback for PDFs without a recognisable header: lines that start with a date and end
 * with amounts ("13/12/2026 SWIGGY ... 450.00 12,340.50"). With a running balance the
 * direction comes from whether the balance went down or up.
 */
export function parseLooseLines(lines: string[]): ParsedTxn[] {
  const out: ParsedTxn[] = [];
  let prevBalance: number | null = null;
  const MONEY = /-?\(?\d{1,3}(?:,\d{2,3})*(?:\.\d{2})\)?(?:\s*(?:cr|dr)\b)?|-?\d+\.\d{2}(?:\s*(?:cr|dr)\b)?/gi;
  for (const line of lines) {
    const head = line.match(/^\s*(\d{1,2}[-/.\s](?:\d{1,2}|[a-z]{3})[-/.\s,]*\d{2,4}|\d{4}-\d{2}-\d{2})/i);
    if (!head) continue;
    const date = findDate(head[1]);
    if (!date) continue;
    const rest = line.slice(head[0].length);
    const amounts = [...rest.matchAll(MONEY)];
    if (!amounts.length) continue;
    const firstAt = amounts[0].index!;
    const desc = rest.slice(0, firstAt).replace(/\s+/g, " ").trim();
    if (!desc || SKIP_DESC.test(desc)) {
      const b = parseMoney(amounts[amounts.length - 1][0]);
      if (b) prevBalance = b.value * (b.sign === -1 ? -1 : 1);
      continue;
    }
    const money = amounts.map((m) => parseMoney(m[0])).filter((m): m is NonNullable<typeof m> => !!m);
    if (!money.length) continue;
    const amt = money[0];
    let type: TxnType = amt.sign === 1 ? "credit" : "debit";
    if (money.length >= 2) {
      const bal = money[money.length - 1];
      const balance = bal.value * (bal.sign === -1 ? -1 : 1);
      if (!amt.sign && prevBalance !== null) type = balance < prevBalance ? "debit" : "credit";
      prevBalance = balance;
    }
    const merchant = merchantFromNarration(desc);
    out.push({ date, description: desc, merchant, amount: amt.value, type, category: categorize(desc, merchant, type) });
  }
  return out;
}

const BANKS: [RegExp, string][] = [
  [/hdfc/i, "HDFC Bank"],
  [/state bank|\bsbi\b/i, "SBI"],
  [/icici/i, "ICICI Bank"],
  [/axis/i, "Axis Bank"],
  [/kotak/i, "Kotak Bank"],
  [/punjab national|\bpnb\b/i, "PNB"],
  [/bank of baroda|\bbob\b/i, "Bank of Baroda"],
  [/canara/i, "Canara Bank"],
  [/union bank/i, "Union Bank"],
  [/indusind/i, "IndusInd Bank"],
  [/yes bank/i, "Yes Bank"],
  [/idfc/i, "IDFC First"],
  [/federal bank/i, "Federal Bank"],
];

/** Bank name from the statement's own text (header, address, IFSC), else from the file name. */
export function detectBank(text: string, fileName: string): string | null {
  for (const [re, name] of BANKS) if (re.test(text.slice(0, 4000))) return name;
  for (const [re, name] of BANKS) if (re.test(fileName)) return name;
  return null;
}

export function detectCurrency(text: string): string | null {
  if (/₹|\binr\b|\brs\.?\s*\d/i.test(text)) return "INR";
  if (/€|\beur\b/i.test(text)) return "EUR";
  if (/£|\bgbp\b/i.test(text)) return "GBP";
  if (/\baed\b/i.test(text)) return "AED";
  if (/\busd\b|us\$/i.test(text)) return "USD";
  return null;
}
