/**
 * Picks the useful fields out of the text read from a bill. Plain rules, no AI.
 * Labels are covered for English, Hindi, German, Spanish and Dutch bills.
 */
export interface ParsedReceipt {
  amount: number | null;
  date: string | null;
  merchant: string | null;
  tax: number | null;
  currency: string | null;
  category: string | null;
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Strongest first: a "grand total" line beats a plain "total" line.
const TOTAL_LABELS: [RegExp, number][] = [
  [/grand\s*total|net\s*payable|amount\s*payable|total\s*payable|bill\s*amount|net\s*amount|zu\s*zahlen|gesamtbetrag|te\s*betalen|total\s*a\s*pagar|importe\s*total|kul\s*rashi|कुल\s*राशि|देय\s*राशि/, 3],
  [/total\s*amount|amount\s*due|balance\s*due|totaal|summe|gesamt|importe|कुल/, 2],
  [/\btotal\b|\bamount\b|\bbetrag\b|\bbedrag\b/, 1],
];
const NOT_TOTAL = /sub\s*-?\s*total|zwischensumme|subtotaal|total\s*(qty|quantity|items?|savings?|discount)|you\s*saved|round\s*off|tendered|change\b|cambio|wechselgeld|wisselgeld/;
const TAX_LABELS = /\b(c\s*gst|s\s*gst|i\s*gst|ut\s*gst|gst|vat|mwst|ust|iva|btw|cess)\b/;
const NOT_TAX = /gstin|gst\s*no|vat\s*(no|reg|id)|ust-?id|btw-?nr|incl|inkl|excl|exkl|@\s*0/;

// Amounts like 1,240.50 / 1.240,50 / 1 240,50 / 1,23,456.78 (Indian lakh grouping) / 450 / 450.00; skips percentages.
const AMOUNT =
  /(?<![\d.,])(\d{1,3}(?:[.,\s]\d{3})+(?:[.,]\d{1,2})?|\d{1,2}(?:,\d{2})+,\d{3}(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d.,]*\s*%)(?![\d])/g;

export function toNumber(raw: string): number | null {
  const s = raw.replace(/\s/g, "");
  const lastSep = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  let n: number;
  if (lastSep >= 0 && s.length - lastSep - 1 <= 2) {
    n = parseFloat(s.slice(0, lastSep).replace(/[.,]/g, "") + "." + s.slice(lastSep + 1));
  } else {
    n = parseFloat(s.replace(/[.,]/g, ""));
  }
  return Number.isFinite(n) ? n : null;
}

const amountsIn = (line: string): number[] =>
  [...line.replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, " ").matchAll(AMOUNT)]
    .map((m) => toNumber(m[1]))
    .filter((n): n is number => n !== null && n > 0 && n < 10_000_000);

const MONTHS: Record<string, number> = {
  jan: 1, ene: 1, januar: 1, january: 1, enero: 1, januari: 1,
  feb: 2, februar: 2, february: 2, febrero: 2, februari: 2,
  mar: 3, mär: 3, maerz: 3, märz: 3, march: 3, marzo: 3, mrt: 3, maart: 3,
  apr: 4, abr: 4, april: 4, abril: 4,
  may: 5, mai: 5, mayo: 5, mei: 5,
  jun: 6, june: 6, juni: 6, junio: 6,
  jul: 7, july: 7, juli: 7, julio: 7,
  aug: 8, ago: 8, august: 8, agosto: 8, augustus: 8,
  sep: 9, sept: 9, september: 9, septiembre: 9,
  oct: 10, okt: 10, october: 10, oktober: 10, octubre: 10,
  nov: 11, november: 11, noviembre: 11,
  dec: 12, dez: 12, dic: 12, december: 12, dezember: 12, diciembre: 12,
};

const iso = (y: number, m: number, d: number): string | null => {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

export function findDate(text: string): string | null {
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  // Bills in India and Europe write the day first.
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})\b/);
  if (m) {
    const r = iso(+m[3], +m[2], +m[1]) || iso(+m[3], +m[1], +m[2]);
    if (r) return r;
  }
  m = fold(text).match(/\b(\d{1,2})[\s.-]*([a-z]{3,10})\.?[\s,.-]*(\d{4}|\d{2})\b/);
  if (m && MONTHS[m[2]]) return iso(+m[3], MONTHS[m[2]], +m[1]);
  return null;
}

const CURRENCIES: [RegExp, string][] = [
  [/₹|\brs\.?\s*\d|\binr\b|रु/i, "INR"],
  [/€|\beur\b/i, "EUR"],
  [/£|\bgbp\b/i, "GBP"],
  [/\baed\b|\bdhs?\b/i, "AED"],
  [/\bsgd\b|s\$/i, "SGD"],
  [/\busd\b|us\$|\$/i, "USD"],
];

const MERCHANT_SKIP = /invoice|receipt|bill\b|rechnung|factura|ticket|bon\b|kassenbon|gstin|gst\s*no|tel|phone|ph[:.]|mob|fssai|cin\b|date|datum|fecha|www\.|@|welcome|thank|original|duplicate|copy|cash\s*memo/i;

function findMerchant(lines: string[]): string | null {
  for (const line of lines.slice(0, 6)) {
    const clean = line.replace(/[*#=_~|]+/g, " ").replace(/\s{2,}/g, " ").trim();
    const letters = (clean.match(/\p{L}/gu) || []).length;
    if (letters < 3 || letters < clean.length * 0.5 || MERCHANT_SKIP.test(clean)) continue;
    return clean.length > 60 ? clean.slice(0, 60).trim() : clean;
  }
  return null;
}

// Shop name or words on the bill -> one of the app's categories.
const CATEGORY_RULES: [RegExp, string][] = [
  [/swiggy|zomato|restaurant|restaurante|cafe|caf\b|coffee|starbucks|bakery|bhavan|dhaba|biryani|pizza|domino|kfc|mcdonald|burger|food|kitchen|eatery|bistro|gaststätte|imbiss|bar\b|pub\b|dine|dining|sweets|mithai|chai/i, "Food & Dining"],
  [/bigbasket|blinkit|zepto|instamart|dmart|d-mart|reliance\s*fresh|more\s*retail|spencer|nature'?s\s*basket|supermarket|super\s*market|hypermarket|grocer|kirana|provision|mart\b|rewe|edeka|aldi|lidl|mercadona|carrefour|albert\s*heijn|jumbo|vegetable|fruits?/i, "Groceries"],
  [/pharma|chemist|medical|medicine|apollo|medplus|netmeds|hospital|clinic|diagnostic|lab\b|apotheke|farmacia|apotheek|dr\.\s/i, "Health & Medical"],
  [/petrol|diesel|fuel|indian\s*oil|iocl|bharat\s*petroleum|bpcl|hpcl|hindustan\s*petroleum|shell|uber|ola\b|rapido|metro|parking|toll|fastag|taxi|tankstelle|gasolinera/i, "Transportation"],
  [/hotel|resort|airline|indigo|air\s*india|vistara|irctc|railway|makemytrip|goibibo|booking\.com|airbnb|oyo/i, "Travel"],
  [/electricity|bescom|tneb|msedcl|water\s*bill|gas\s*bill|broadband|airtel|jio|vodafone|vi\b|bsnl|recharge|dth|tata\s*play|postpaid/i, "Utilities & Bills"],
  [/pvr|inox|cinema|movie|bookmyshow|theatre|theater|kino|cine\b|bioscoop|game|netflix|spotify|hotstar/i, "Entertainment"],
  [/salon|spa\b|parlour|parlor|barber|friseur|peluquer|kapper|nykaa|cosmetic/i, "Personal Care"],
  [/school|college|tuition|academy|course|books?\b|stationery|university|udemy|coursera/i, "Education"],
  [/amazon|flipkart|myntra|ajio|meesho|lifestyle|westside|pantaloons|trends|decathlon|ikea|croma|reliance\s*digital|mall|store|shop|fashion|textiles?|garments?|footwear|electronics/i, "Shopping"],
];

export function suggestCategory(merchant: string | null, text: string): string | null {
  for (const hay of [merchant || "", text]) {
    for (const [re, cat] of CATEGORY_RULES) if (re.test(hay)) return cat;
  }
  return null;
}

export function parseReceipt(text: string): ParsedReceipt {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  let best: { rank: number; amount: number } | null = null;
  lines.forEach((line, i) => {
    const f = fold(line);
    if (NOT_TOTAL.test(f)) return;
    const hit = TOTAL_LABELS.find(([re]) => re.test(f));
    if (!hit) return;
    let nums = amountsIn(line);
    if (!nums.length && lines[i + 1]) nums = amountsIn(lines[i + 1]);
    if (!nums.length) return;
    const amount = nums[nums.length - 1];
    if (!best || hit[1] > best.rank || (hit[1] === best.rank && amount > best.amount)) best = { rank: hit[1], amount };
  });
  let amount: number | null = best ? (best as { amount: number }).amount : null;
  if (amount === null) {
    const withDecimals = lines.flatMap((l) => (/[.,]\d{2}\b/.test(l) ? amountsIn(l) : []));
    amount = withDecimals.length ? Math.max(...withDecimals) : null;
  }

  let tax = 0;
  for (const line of lines) {
    const f = fold(line);
    if (!TAX_LABELS.test(f) || NOT_TAX.test(f) || NOT_TOTAL.test(f)) continue;
    const nums = amountsIn(line.replace(/\d+(?:[.,]\d+)?\s*%/g, " "));
    if (nums.length) tax += nums[nums.length - 1];
  }
  tax = Math.round(tax * 100) / 100;

  const merchant = findMerchant(lines);
  const currency = CURRENCIES.find(([re]) => re.test(text))?.[1] || null;
  return {
    amount: amount !== null ? Math.round(amount * 100) / 100 : null,
    date: findDate(text),
    merchant,
    tax: tax > 0 && (amount === null || tax < amount) ? tax : null,
    currency,
    category: suggestCategory(merchant, text),
  };
}
