import { describe, expect, it } from "vitest";
import { categorize, headerColumns, merchantFromNarration, parseLooseLines, parseMoney, parseRows, pdfPagesToRows, type PdfItem } from "./parseStatement";
import { buildReport, matchExpenses, statementKeys, txnKey, type StatementTxn } from "./report";
import type { Expense } from "../types";

describe("header detection", () => {
  it("finds the columns of common Indian bank layouts", () => {
    expect(headerColumns(["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"])).toMatchObject({ date: 0, desc: 1, ref: 2, valueDate: 3, debit: 4, credit: 5, balance: 6 });
    expect(headerColumns(["Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance"])).toMatchObject({ date: 0, desc: 2, debit: 4, credit: 5, balance: 6 });
    expect(headerColumns(["S No.", "Value Date", "Transaction Date", "Cheque Number", "Transaction Remarks", "Withdrawal Amount (INR )", "Deposit Amount (INR )", "Balance (INR )"])).toMatchObject({ date: 2, desc: 4, debit: 5, credit: 6, balance: 7 });
    expect(headerColumns(["Date", "Description", "Amount", "Dr / Cr"])).toMatchObject({ amount: 2, kind: 3 });
    expect(headerColumns(["13/12/2026", "UPI credit", "450.00"])).toBeNull();
  });
});

describe("money", () => {
  it("reads signs, Dr/Cr suffixes and Indian grouping", () => {
    expect(parseMoney("1,23,456.78")).toEqual({ value: 123456.78, sign: 0 });
    expect(parseMoney("450.00 Dr")).toEqual({ value: 450, sign: -1 });
    expect(parseMoney("(99.50)")).toEqual({ value: 99.5, sign: -1 });
    expect(parseMoney("₹ 1,200 CR")).toEqual({ value: 1200, sign: 1 });
    expect(parseMoney(-25)).toEqual({ value: 25, sign: -1 });
    expect(parseMoney("UPI-123")).toBeNull();
  });
});

describe("narration", () => {
  it("pulls the merchant out of bank narrations", () => {
    expect(merchantFromNarration("UPI-SWIGGY LIMITED-SWIGGY@ICICI-ICIC0DC0099-412345678901-PAYMENT")).toBe("Swiggy");
    expect(merchantFromNarration("UPI/DR/412345678901/ZOMATO/YESB/zomato@yesbank/Pay")).toBe("Zomato");
    expect(merchantFromNarration("POS 416021XXXXXX1234 AMAZON PAY IN")).toBe("Amazon");
    expect(merchantFromNarration("ATM WDL 12345 MG ROAD")).toBe("ATM withdrawal");
    expect(merchantFromNarration("NEFT DR-HDFC0000001-RAHUL SHARMA-NETBANK")).toBe("Rahul Sharma");
  });
  it("categorises spends, money movements and income", () => {
    expect(categorize("UPI-SWIGGY LIMITED-SWIGGY@ICICI", "Swiggy", "debit")).toBe("Food & Dining");
    expect(categorize("ATM WDL", "ATM withdrawal", "debit")).toBe("Cash Withdrawal");
    expect(categorize("ACH D- BAJAJ FINANCE EMI", "Bajaj Finance Emi", "debit")).toBe("Loans & EMI");
    expect(categorize("NEFT DR-HDFC0000001-RAHUL SHARMA", "Rahul Sharma", "debit")).toBe("Transfers");
    expect(categorize("SALARY DEC 2026 ACME", "Acme", "credit")).toBe("Salary");
  });
});

describe("rows", () => {
  it("parses a debit/credit table with wrapped narrations and repeated page headers", () => {
    const header = ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"];
    const txns = parseRows([
      ["HDFC BANK LTD", null, null],
      header,
      ["01/12/26", "OPENING BALANCE", null, null, null, null, "50,000.00"],
      ["02/12/26", "UPI-SWIGGY LIMITED-SWIGGY@ICICI", "0000412345", "02/12/26", "450.00", null, "49,550.00"],
      [null, "-ICIC0DC0099-PAYMENT", null, null, null, null, null],
      ["05/12/26", "SALARY DEC ACME CORP", "0000412346", "05/12/26", null, "85,000.00", "1,34,550.00"],
      header,
      [new Date(2026, 11, 7), "ATM WDL MG ROAD", "", "", 2000, null, 132550],
      ["", "Page 2 of 2", "", "", "", "", ""],
    ]);
    expect(txns).toHaveLength(3);
    expect(txns[0]).toMatchObject({ date: "2026-12-02", amount: 450, type: "debit", merchant: "Swiggy", category: "Food & Dining" });
    expect(txns[0].description).toContain("PAYMENT");
    expect(txns[1]).toMatchObject({ date: "2026-12-05", amount: 85000, type: "credit", category: "Salary" });
    expect(txns[2]).toMatchObject({ date: "2026-12-07", amount: 2000, type: "debit", category: "Cash Withdrawal" });
  });

  it("uses a Dr/Cr column, a sign, or the running balance when there is one amount column", () => {
    expect(parseRows([["Date", "Description", "Amount", "Dr/Cr"], ["2026-12-02", "Uber", "300", "DR"], ["2026-12-03", "Refund Uber", "300", "CR"]]).map((t) => t.type)).toEqual(["debit", "credit"]);
    expect(parseRows([["Date", "Description", "Amount"], ["13.12.2026", "Rewe", -42.5], ["14.12.2026", "Gehalt", 3000]]).map((t) => t.type)).toEqual(["debit", "credit"]);
    const byBalance = parseRows([["Date", "Particulars", "Amount", "Balance"], ["01-12-2026", "B/F", "", "1000.00"], ["02-12-2026", "Zepto", "200.00", "800.00"], ["03-12-2026", "IMPS from Priya", "500.00", "1300.00"]]);
    expect(byBalance.map((t) => [t.type, t.category])).toEqual([["debit", "Groceries"], ["credit", "Transfers In"]]);
    const newestFirst = parseRows([["Date", "Particulars", "Amount", "Balance"], ["03-12-2026", "IMPS from Priya", "500.00", "1300.00"], ["02-12-2026", "Zepto", "200.00", "800.00"], ["01-12-2026", "B/F", "", "1000.00"]]);
    expect(newestFirst.map((t) => [t.type, t.category])).toEqual([["credit", "Transfers In"], ["debit", "Groceries"]]);
    const head = ["Date", "Particulars", "Amount", "Balance"];
    const pages = parseRows([head, ["03-12-2026", "IMPS from Priya", "500.00", "1150.00"], ["02-12-2026", "Uber", "100.00", "650.00"], ["02-12-2026", "Carried forward", "", "650.00"], head, ["02-12-2026", "Brought forward", "", "650.00"], ["01-12-2026", "Zepto", "200.00", "750.00"], ["01-12-2026", "Opening balance", "", "950.00"]]);
    expect(pages.map((t) => t.type)).toEqual(["credit", "debit", "debit"]);
    const sheets = parseRows([head, ["01-12-2026", "Zepto", "200.00", "800.00"], ["02-12-2026", "Uber", "100.00", "700.00"], ["03-12-2026", "Blinkit", "50.00", "650.00"], head, ["01-11-2026", "B/F", "", "2000.00"], ["02-11-2026", "Swiggy", "300.00", "1700.00"], ["03-11-2026", "IMPS from Priya", "500.00", "2200.00"]]);
    expect(sheets.slice(1).map((t) => t.type)).toEqual(["debit", "debit", "debit", "credit"]);
  });
});

describe("dates", () => {
  it("reads a month-first export in the right months", () => {
    const txns = parseRows([["Date", "Description", "Debit", "Credit"], ["12/05/2026", "Target", "10", ""], ["12/19/2026", "Walmart", "20", ""]]);
    expect(txns.map((t) => t.date)).toEqual(["2026-12-05", "2026-12-19"]);
    expect(parseRows([["Date", "Description", "Debit", "Credit"], ["05/12/2026", "Zepto", "10", ""]])[0].date).toBe("2026-12-05");
    const dayFirst = parseRows([["Generated on 12/19/2026"], ["Date", "Description", "Debit", "Credit"], ["05/12/2026", "Zepto", "10", ""], ["07/12/2026", "Uber", "20", ""]]);
    expect(dayFirst.map((t) => t.date)).toEqual(["2026-12-05", "2026-12-07"]);
  });
});

describe("pdf", () => {
  const item = (str: string, x: number, y: number, w = str.length * 5): PdfItem => ({ str, x, y, w });
  it("puts PDF text into the header's columns, across pages", () => {
    const head = (y: number) => [item("Date", 40, y), item("Narration", 100, y), item("Withdrawal", 330, y, 50), item("Deposit", 400, y, 40), item("Balance", 470, y, 40)];
    const pages = [
      [item("ICICI Bank statement", 40, 800), ...head(700), item("02/12/2026", 40, 680), item("UPI/DR/4123/BLINKIT/YESB", 100, 680), item("1,234.00", 340, 680, 40), item("8,766.00", 470, 680, 40), item("/Pay", 100, 668, 20)],
      [item("03/12/2026", 40, 780), item("NEFT CR ACME SALARY", 100, 780), item("50,000.00", 400, 780, 45), item("58,766.00", 470, 780, 45)],
    ];
    const txns = parseRows(pdfPagesToRows(pages));
    expect(txns.map((t) => [t.date, t.type, t.amount, t.category])).toEqual([
      ["2026-12-02", "debit", 1234, "Groceries"],
      ["2026-12-03", "credit", 50000, "Salary"],
    ]);
  });
  it("falls back to date + amounts + balance lines", () => {
    const txns = parseLooseLines(["Account summary", "01 Dec 2026 Opening Balance 10,000.00", "02 Dec 2026 PVR CINEMAS 600.00 9,400.00", "04 Dec 2026 IMPS FROM RAHUL 1,000.00 10,400.00"]);
    expect(txns.map((t) => [t.date, t.type, t.amount, t.category])).toEqual([
      ["2026-12-02", "debit", 600, "Entertainment"],
      ["2026-12-04", "credit", 1000, "Transfers In"],
    ]);
  });
});

describe("report", () => {
  const t = (date: string, amount: number, category: string, type: "debit" | "credit" = "debit", merchant = category): StatementTxn => {
    const base = { date, amount, category, type, merchant, description: merchant };
    return { ...base, id: `${date}-${amount}`, statementId: "s", currency: "INR", key: txnKey(base, "INR") };
  };
  it("totals the month and compares with the previous month and average", () => {
    const txns = [
      t("2026-10-05", 3000, "Food & Dining"),
      t("2026-11-03", 1000, "Food & Dining"),
      t("2026-11-20", 2000, "Shopping"),
      t("2026-12-02", 1500, "Food & Dining"),
      t("2026-12-09", 500, "Food & Dining"),
      t("2026-12-10", 4000, "Travel"),
      t("2026-12-01", 80000, "Salary", "credit"),
    ];
    const exp = [{ id: "e1", title: "x", amount: 500, currency: "INR", date: "2026-12-10", category: "Food & Dining", tags: [], paymentMethod: "Cash", createdAt: "" }] as Expense[];
    const r = buildReport(txns, exp, "2026-12", "INR");
    expect(r.spent).toBe(6000);
    expect(r.received).toBe(80000);
    expect(r.prevSpent).toBe(3000);
    expect(r.avgSpent).toBe(3000);
    expect(r.categories[0]).toMatchObject({ category: "Travel", amount: 4000, prev: 0 });
    expect(r.categories[1]).toMatchObject({ category: "Food & Dining", amount: 2000, prev: 1000, count: 2 });
    expect(r.trend.map((m) => m.spent)).toEqual([0, 0, 0, 3000, 3000, 6000]);
    expect(r.logged).toBe(500);
    expect(r.notInExpenses.map((x) => x.amount)).toEqual([1500, 4000]);
  });
  it("pairs each expense with one statement payment", () => {
    const two = [t("2026-12-03", 500, "Food & Dining"), t("2026-12-04", 500, "Food & Dining")];
    two[1].id = "second";
    const exp = [{ id: "e1", title: "Swiggy", amount: 500, currency: "INR", date: "2026-12-03", category: "Food & Dining", tags: [], paymentMethod: "UPI", createdAt: "" }] as Expense[];
    const m = matchExpenses(two, exp);
    expect([...m.keys()]).toEqual([two[0].id]);
    expect(buildReport(two, exp, "2026-12", "INR").notInExpenses.map((x) => x.id)).toEqual(["second"]);
    const straddle = [t("2026-11-30", 500, "Food & Dining"), t("2026-12-01", 500, "Food & Dining")];
    straddle[0].id = "nov";
    straddle[1].id = "dec";
    expect([...matchExpenses(straddle, [{ ...exp[0], date: "2026-12-01" }]).keys()]).toEqual(["dec"]);
  });
});

describe("statement keys", () => {
  it("keeps equal rows in one file apart but matches them across overlapping files", () => {
    const atm = { date: "2026-12-05", type: "debit" as const, amount: 2000, description: "ATM WDL 0912 MG ROAD", merchant: "ATM withdrawal", category: "Cash Withdrawal" };
    const swiggy = (ref: string) => ({ ...atm, amount: 450, description: `UPI-SWIGGY LIMITED-SWIGGY@ICICI-ICIC0DC0099-${ref}-PAYMENT` });
    const a = statementKeys([atm, atm, swiggy("412345678901"), swiggy("412345678902")], "INR");
    expect(new Set(a).size).toBe(4);
    expect(statementKeys([atm, atm], "INR")).toEqual(a.slice(0, 2));
  });
});
