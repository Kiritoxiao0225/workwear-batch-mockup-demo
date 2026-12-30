SET LOCAL search_path TO garment_catalog, public;
-- Express channel (极速通道 / evolink) uses an independent spendable/held balance separate from
-- the standard/general balance (经典通道及其他功能). Existing balances stay standard, and express
-- starts at 0 until topped up by an administrator.

ALTER TABLE credit_accounts
  ADD COLUMN express_balance_cents bigint NOT NULL DEFAULT 0 CHECK (express_balance_cents >= 0),
  ADD COLUMN express_held_cents bigint NOT NULL DEFAULT 0 CHECK (express_held_cents >= 0);

ALTER TABLE credit_holds
  ADD COLUMN wallet text NOT NULL DEFAULT 'standard' CHECK (wallet IN ('standard', 'express'));

ALTER TABLE credit_ledger
  ADD COLUMN wallet text NOT NULL DEFAULT 'standard' CHECK (wallet IN ('standard', 'express'));
