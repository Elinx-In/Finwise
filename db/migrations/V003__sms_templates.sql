-- Indian bank SMS templates (v1 SMS import). The app downloads these from GET /api/v1/sms-templates.
-- body_pattern is a JavaScript regex (matched case-insensitively) with named groups:
-- amount, merchant, account, ref, date. Keep in sync with mobile/src/sms/templates.ts (built-in fallback).
INSERT INTO sms_templates (country_code, bank_name, sender_pattern, body_pattern, txn_type)
SELECT * FROM (VALUES
  ('IN', 'HDFC Bank', $re$HDFCBK|HDFCBN$re$, $re$Sent\s+(?:Rs\.?|INR)\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+From\s+HDFC\s+Bank\s+A\/?C\s+[*xX]*(?<account>\d{3,6})\s+To\s+(?<merchant>.+?)\s+On\s+(?<date>[\d\/-]+)\s+Ref\s+(?<ref>\d+)$re$, 'debit'),
  ('IN', 'HDFC Bank', $re$HDFCBK|HDFCBN$re$, $re$Spent\s+(?:Rs\.?|INR)\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+On\s+HDFC\s+Bank\s+Card\s+[*xX]*(?<account>\d{4})\s+At\s+(?<merchant>.+?)\s+On\s+(?<date>\d{4}-\d{2}-\d{2})$re$, 'debit'),
  ('IN', 'HDFC Bank', $re$HDFCBK|HDFCBN$re$, $re$(?:Rs\.?|INR)\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+debited\s+from\s+a\/c\s+[*xX]*(?<account>\d{3,6})\s+on\s+(?<date>[\d\/-]+)\s+to\s+(?:VPA\s+)?(?<merchant>[^\s(]+)(?:.*?UPI\s+Ref\s+No\.?\s*(?<ref>\d+))?$re$, 'debit'),
  ('IN', 'SBI', $re$SBIUPI|SBIINB|ATMSBI|CBSSBI|SBIPSG$re$, $re$A\/C\s+[xX*]*(?<account>\d{3,6})\s+debited\s+by\s+(?<amount>[\d,]+(?:\.\d{1,2})?)\s+on\s+date\s+(?<date>\w+)\s+trf\s+to\s+(?<merchant>.+?)\s+Refno\s+(?<ref>\d+)$re$, 'debit'),
  ('IN', 'ICICI Bank', $re$ICICIB|ICICIT$re$, $re$Acct\s+[xX*]*(?<account>\d{3,6})\s+debited\s+(?:for|with)\s+(?:Rs\.?|INR)\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+on\s+(?<date>[\w-]+);\s*(?<merchant>.+?)\s+credited\.\s*UPI:\s*(?<ref>\d+)$re$, 'debit'),
  ('IN', 'Axis Bank', $re$AXISBK$re$, $re$INR\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+debited\s+A\/c\s+no\.\s+[xX*]*(?<account>\d{3,6})\s+(?<date>[\d-]+),.*?UPI\/P2[AM]\/(?<ref>\d+)\/(?<merchant>[^\s\/]+)$re$, 'debit'),
  ('IN', 'Kotak Bank', $re$KOTAKB$re$, $re$Sent\s+Rs\.?\s*(?<amount>[\d,]+(?:\.\d{1,2})?)\s+from\s+Kotak\s+Bank\s+AC\s+[xX*]*(?<account>\d{3,6})\s+to\s+(?<merchant>\S+)\s+on\s+(?<date>[\d-]+)\.\s*UPI\s+Ref\s+(?<ref>\d+)$re$, 'debit')
) AS t(country_code, bank_name, sender_pattern, body_pattern, txn_type)
WHERE NOT EXISTS (SELECT 1 FROM sms_templates WHERE country_code = 'IN');
