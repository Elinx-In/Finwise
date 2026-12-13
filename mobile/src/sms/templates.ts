export interface SmsTemplate {
  id: number | string;
  bank: string;
  senderPattern: string;
  /** JavaScript regex with named groups: amount, merchant, account, ref, date. Matched case-insensitively. */
  bodyPattern: string;
  type: "debit" | "credit";
}

const AMT = String.raw`(?<amount>[\d,]+(?:\.\d{1,2})?)`;

/**
 * Built-in Indian bank templates. The server sends the current list (db/migrations/V003), which
 * replaces these, so new banks or changed wording need no app update.
 */
export const BUILT_IN_TEMPLATES: SmsTemplate[] = [
  {
    id: "hdfc-upi",
    bank: "HDFC Bank",
    senderPattern: "HDFCBK|HDFCBN",
    bodyPattern: String.raw`Sent\s+(?:Rs\.?|INR)\s*${AMT}\s+From\s+HDFC\s+Bank\s+A\/?C\s+[*xX]*(?<account>\d{3,6})\s+To\s+(?<merchant>.+?)\s+On\s+(?<date>[\d\/-]+)\s+Ref\s+(?<ref>\d+)`,
    type: "debit",
  },
  {
    id: "hdfc-card",
    bank: "HDFC Bank",
    senderPattern: "HDFCBK|HDFCBN",
    bodyPattern: String.raw`Spent\s+(?:Rs\.?|INR)\s*${AMT}\s+On\s+HDFC\s+Bank\s+Card\s+[*xX]*(?<account>\d{4})\s+At\s+(?<merchant>.+?)\s+On\s+(?<date>\d{4}-\d{2}-\d{2})`,
    type: "debit",
  },
  {
    id: "hdfc-debit",
    bank: "HDFC Bank",
    senderPattern: "HDFCBK|HDFCBN",
    bodyPattern: String.raw`(?:Rs\.?|INR)\s*${AMT}\s+debited\s+from\s+a\/c\s+[*xX]*(?<account>\d{3,6})\s+on\s+(?<date>[\d\/-]+)\s+to\s+(?:VPA\s+)?(?<merchant>[^\s(]+)(?:.*?UPI\s+Ref\s+No\.?\s*(?<ref>\d+))?`,
    type: "debit",
  },
  {
    id: "sbi-upi",
    bank: "SBI",
    senderPattern: "SBIUPI|SBIINB|ATMSBI|CBSSBI|SBIPSG",
    bodyPattern: String.raw`A\/C\s+[xX*]*(?<account>\d{3,6})\s+debited\s+by\s+${AMT}\s+on\s+date\s+(?<date>\w+)\s+trf\s+to\s+(?<merchant>.+?)\s+Refno\s+(?<ref>\d+)`,
    type: "debit",
  },
  {
    id: "icici-upi",
    bank: "ICICI Bank",
    senderPattern: "ICICIB|ICICIT",
    bodyPattern: String.raw`Acct\s+[xX*]*(?<account>\d{3,6})\s+debited\s+(?:for|with)\s+(?:Rs\.?|INR)\s*${AMT}\s+on\s+(?<date>[\w-]+);\s*(?<merchant>.+?)\s+credited\.\s*UPI:\s*(?<ref>\d+)`,
    type: "debit",
  },
  {
    id: "axis-upi",
    bank: "Axis Bank",
    senderPattern: "AXISBK",
    bodyPattern: String.raw`INR\s*${AMT}\s+debited\s+A\/c\s+no\.\s+[xX*]*(?<account>\d{3,6})\s+(?<date>[\d-]+),.*?UPI\/P2[AM]\/(?<ref>\d+)\/(?<merchant>[^\s\/]+)`,
    type: "debit",
  },
  {
    id: "kotak-upi",
    bank: "Kotak Bank",
    senderPattern: "KOTAKB",
    bodyPattern: String.raw`Sent\s+Rs\.?\s*${AMT}\s+from\s+Kotak\s+Bank\s+AC\s+[xX*]*(?<account>\d{3,6})\s+to\s+(?<merchant>\S+)\s+on\s+(?<date>[\d-]+)\.\s*UPI\s+Ref\s+(?<ref>\d+)`,
    type: "debit",
  },
];
