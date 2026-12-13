-- better-auth 1.7.0-1.7.2 required account.issuer; 1.7.3+ reverted that. Idempotent cleanup.
DROP INDEX IF EXISTS "account_issuer_accountId_uidx";--> statement-breakpoint
ALTER TABLE "account" DROP COLUMN IF EXISTS "issuer";
