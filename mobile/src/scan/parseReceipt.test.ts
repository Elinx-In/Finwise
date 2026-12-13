import { describe, expect, it } from "vitest";
import { findDate, parseReceipt, toNumber } from "./parseReceipt";

describe("toNumber", () => {
  it("reads both decimal styles", () => {
    expect(toNumber("1,240.50")).toBe(1240.5);
    expect(toNumber("1.240,50")).toBe(1240.5);
    expect(toNumber("1 240,50")).toBe(1240.5);
    expect(toNumber("1,240")).toBe(1240);
    expect(toNumber("12,5")).toBe(12.5);
  });
});

describe("findDate", () => {
  it("reads common bill dates", () => {
    expect(findDate("Date: 13/12/2026 19:42")).toBe("2026-12-13");
    expect(findDate("13-Dec-26")).toBe("2026-12-13");
    expect(findDate("Datum 13.12.2026")).toBe("2026-12-13");
    expect(findDate("2026-12-13")).toBe("2026-12-13");
    expect(findDate("Fecha: 5 dic 2026")).toBe("2026-12-05");
  });
});

describe("parseReceipt", () => {
  it("reads an Indian restaurant bill with GST", () => {
    const r = parseReceipt(`SARAVANA BHAVAN
T. Nagar, Chennai
GSTIN 33AABCS1234F1Z5
TAX INVOICE
Date: 13/12/2026  Bill No 4512
Masala Dosa  2  240.00
Filter Coffee  2  120.00
Sub Total  360.00
CGST 2.5%  9.00
SGST 2.5%  9.00
Round Off  0.00
Grand Total  ₹ 378.00
Thank you visit again`);
    expect(r).toEqual({ amount: 378, date: "2026-12-13", merchant: "SARAVANA BHAVAN", tax: 18, currency: "INR", category: "Food & Dining" });
  });

  it("reads a German supermarket receipt", () => {
    const r = parseReceipt(`REWE Markt GmbH
Bahnhofstr. 12, 10115 Berlin
Milch 1,29
Brot 2,49
SUMME EUR 3,78
Bar 5,00
Rückgeld 1,22
MwSt 7% 0,25
13.12.2026 18:02`);
    expect(r.amount).toBe(3.78);
    expect(r.currency).toBe("EUR");
    expect(r.date).toBe("2026-12-13");
    expect(r.merchant).toBe("REWE Markt GmbH");
    expect(r.tax).toBe(0.25);
    expect(r.category).toBe("Groceries");
  });

  it("reads Spanish and Dutch totals", () => {
    expect(parseReceipt("Restaurante El Sol\nTOTAL A PAGAR 1.240,50 €\nIVA 10% 112,77").amount).toBe(1240.5);
    expect(parseReceipt("Albert Heijn\nSubtotaal 12,00\nTe betalen 12,40\nBTW 9% 1,02").amount).toBe(12.4);
  });

  it("falls back to the largest amount when there is no total label", () => {
    expect(parseReceipt("Apollo Pharmacy\nParacetamol 35.50\nVitamin C 120.00").amount).toBe(120);
  });

  it("returns empty fields for unreadable text", () => {
    expect(parseReceipt("~~~ ### ~~~")).toEqual({ amount: null, date: null, merchant: null, tax: null, currency: null, category: null });
  });
});

describe("Indian digit grouping", () => {
  it("reads lakh-grouped totals", () => {
    expect(parseReceipt("Kalyan Jewellers\nGrand Total ₹1,23,456.78").amount).toBe(123456.78);
    expect(parseReceipt("Showroom\nNet Amount 12,34,567").amount).toBe(1234567);
  });
});
