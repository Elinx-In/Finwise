-- Reference data: currencies, countries (import channel per country) and the default categories.

INSERT INTO currencies (code, name, symbol, decimals) VALUES
  ('INR', 'Indian Rupee', '₹', 2),
  ('USD', 'US Dollar', '$', 2),
  ('EUR', 'Euro', '€', 2),
  ('GBP', 'British Pound', '£', 2),
  ('AED', 'UAE Dirham', 'AED', 2),
  ('SGD', 'Singapore Dollar', 'S$', 2),
  ('AUD', 'Australian Dollar', 'A$', 2),
  ('CAD', 'Canadian Dollar', 'C$', 2),
  ('JPY', 'Japanese Yen', '¥', 0),
  ('CHF', 'Swiss Franc', 'CHF', 2),
  ('CNY', 'Chinese Yuan', '¥', 2),
  ('SAR', 'Saudi Riyal', 'SAR', 2),
  ('MYR', 'Malaysian Ringgit', 'RM', 2),
  ('LKR', 'Sri Lankan Rupee', 'Rs', 2),
  ('BRL', 'Brazilian Real', 'R$', 2),
  ('MXN', 'Mexican Peso', 'Mex$', 2)
ON CONFLICT (code) DO NOTHING;

-- India reads bank SMS; other countries use email import (v2), so SMS stays off there.
INSERT INTO countries (code, name, default_currency, sms_import_enabled, email_import_enabled, decimal_separator, date_format, sort_order) VALUES
  ('IN', 'India',                'INR', true,  false, '.', 'DD/MM/YYYY', 1),
  ('US', 'United States',        'USD', false, false, '.', 'MM/DD/YYYY', 10),
  ('GB', 'United Kingdom',       'GBP', false, false, '.', 'DD/MM/YYYY', 11),
  ('DE', 'Germany',              'EUR', false, false, ',', 'DD.MM.YYYY', 12),
  ('NL', 'Netherlands',          'EUR', false, false, ',', 'DD-MM-YYYY', 13),
  ('ES', 'Spain',                'EUR', false, false, ',', 'DD/MM/YYYY', 14),
  ('FR', 'France',               'EUR', false, false, ',', 'DD/MM/YYYY', 15),
  ('IE', 'Ireland',              'EUR', false, false, '.', 'DD/MM/YYYY', 16),
  ('CH', 'Switzerland',          'CHF', false, false, '.', 'DD.MM.YYYY', 17),
  ('AE', 'United Arab Emirates', 'AED', false, false, '.', 'DD/MM/YYYY', 20),
  ('SA', 'Saudi Arabia',         'SAR', false, false, '.', 'DD/MM/YYYY', 21),
  ('SG', 'Singapore',            'SGD', false, false, '.', 'DD/MM/YYYY', 22),
  ('MY', 'Malaysia',             'MYR', false, false, '.', 'DD/MM/YYYY', 23),
  ('LK', 'Sri Lanka',            'LKR', false, false, '.', 'DD/MM/YYYY', 24),
  ('AU', 'Australia',            'AUD', false, false, '.', 'DD/MM/YYYY', 30),
  ('CA', 'Canada',               'CAD', false, false, '.', 'YYYY-MM-DD', 31),
  ('JP', 'Japan',                'JPY', false, false, '.', 'YYYY/MM/DD', 32)
ON CONFLICT (code) DO NOTHING;

INSERT INTO default_categories (name, color, icon, sort_order) VALUES
  ('Food & Dining',     '#f97316', 'Utensils',       1),
  ('Groceries',         '#10b981', 'ShoppingCart',   2),
  ('Shopping',          '#ec4899', 'ShoppingBag',    3),
  ('Transportation',    '#3b82f6', 'Car',            4),
  ('Utilities & Bills', '#eab308', 'Zap',            5),
  ('Entertainment',     '#8b5cf6', 'Film',           6),
  ('Health & Medical',  '#06b6d4', 'Activity',       7),
  ('Travel',            '#14b8a6', 'Plane',          8),
  ('Subscriptions',     '#6366f1', 'Repeat',         9),
  ('Rent & Housing',    '#0ea5e9', 'Home',          10),
  ('Education',         '#a855f7', 'GraduationCap', 11),
  ('Personal Care',     '#f43f5e', 'Sparkles',      12),
  ('Business',          '#64748b', 'Briefcase',     13),
  ('Other',             '#94a3b8', 'MoreHorizontal', 99)
ON CONFLICT (name) DO NOTHING;
