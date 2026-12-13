import { describe, expect, it } from "vitest";
import { parseBankSms } from "./parseSms";
import { BUILT_IN_TEMPLATES } from "./templates";
import { decide } from "./duplicates";
import type { Expense, Subscription } from "../types";

const at = Date.parse("2026-12-13T14:00:00Z");
const parse = (sender: string, body: string) => parseBankSms(sender, body, at, BUILT_IN_TEMPLATES);

describe("parseBankSms", () => {
  it("reads HDFC UPI", () => {
    const t = parse("AD-HDFCBK", "Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On 13/12/26 Ref 434512345678 Not You? Call 18002586161");
    expect(t).toMatchObject({ amount: 250, merchant: "Swiggy", account: "1234", reference: "HDFC Bank:434512345678", date: "2026-12-13", category: "Food & Dining", fromTemplate: true });
  });
  it("reads HDFC card spends", () => {
    const t = parse("VM-HDFCBK-S", "Spent Rs.1,240.00 On HDFC Bank Card 5678 At AMAZON On 2026-12-12:19:42:10.Not You? To Block+Reissue Call 18002586161");
    expect(t).toMatchObject({ amount: 1240, merchant: "Amazon", date: "2026-12-12", category: "Shopping" });
  });
  it("reads SBI, ICICI, Axis and Kotak", () => {
    expect(parse("JD-SBIUPI", "Dear UPI user A/C X1234 debited by 499.0 on date 13Dec26 trf to JIO Refno 434598765432. If not u? call 1800111109. -SBI")).toMatchObject({ amount: 499, merchant: "Jio", date: "2026-12-13", reference: "SBI:434598765432" });
    expect(parse("AX-ICICIT", "ICICI Bank Acct XX123 debited for Rs 180.00 on 13-Dec-26; UBER INDIA credited. UPI:434511112222. Call 18002662 for dispute.")).toMatchObject({ amount: 180, merchant: "Uber India", category: "Transportation" });
    expect(parse("AX-AXISBK", "INR 75.00 debited A/c no. XX1234 13-12-26, 19:42:10 UPI/P2M/434533334444/BLINKIT Not you? SMS BLOCKUPI")).toMatchObject({ amount: 75, merchant: "Blinkit", category: "Groceries" });
    expect(parse("VK-KOTAKB", "Sent Rs.320.00 from Kotak Bank AC X1234 to zomato@hdfcbank on 13-12-26.UPI Ref 434555556666. Not you, kotak.com/fraud")).toMatchObject({ amount: 320, merchant: "Zomato" });
  });
  it("uses the generic reader for unknown banks and marks it for review", () => {
    const t = parse("BP-FEDBNK", "Rs 600.00 debited from your A/c XX9876 to PVR CINEMAS on 13-12-2026. Ref no 998877665544");
    expect(t).toMatchObject({ amount: 600, fromTemplate: false, merchant: "Pvr Cinemas", category: "Entertainment" });
  });
  it("ignores OTPs and credits", () => {
    expect(parse("AD-HDFCBK", "OTP for txn of Rs 500 is 123456")).toBeNull();
    expect(parse("AD-HDFCBK", "Rs 5000 credited to your a/c XX1234 by NEFT")).toBeNull();
  });
});

const exp = (o: Partial<Expense>): Expense => ({ id: "e1", title: "x", amount: 250, date: "2026-12-13", category: "Other", tags: [], paymentMethod: "UPI", createdAt: "", ...o });
const sub = (o: Partial<Subscription> = {}): Subscription => ({ id: "s1", name: "JioFiber", amount: 999, billingCycle: "monthly", category: "Utilities & Bills", tags: [], nextRenewalDate: "2026-12-14", status: "active", reminderDaysBefore: 3, autoLogExpense: false, ...o });

describe("decide", () => {
  const txn = parse("AD-HDFCBK", "Sent Rs.250.00 From HDFC Bank A/C *1234 To SWIGGY On 13/12/26 Ref 434512345678")!;
  it("skips an SMS that was already imported", () => {
    expect(decide(txn, "", [exp({ smsReference: txn.reference! })], []).kind).toBe("already-imported");
  });
  it("asks when a manual expense has the same amount within 2 days", () => {
    expect(decide(txn, "", [exp({ date: "2026-12-12" })], [])).toEqual({ kind: "possible-duplicate", expenseId: "e1" });
    expect(decide(txn, "", [exp({ date: "2026-12-09" })], []).kind).toBe("new");
  });
  it("matches subscriptions and spots a payment already logged by hand", () => {
    const jio = parse("JD-SBIUPI", "Dear UPI user A/C X1234 debited by 999.0 on date 13Dec26 trf to JIOFIBER Refno 434598765432.")!;
    expect(decide(jio, "", [], [sub()])).toEqual({ kind: "subscription-due", subscriptionId: "s1" });
    expect(decide(jio, "", [exp({ id: "m1", amount: 999, subscriptionId: "s1", date: "2026-12-12" })], [sub({ nextRenewalDate: "2027-01-14" })])).toEqual({ kind: "subscription-paid", subscriptionId: "s1", expenseId: "m1" });
  });
});
