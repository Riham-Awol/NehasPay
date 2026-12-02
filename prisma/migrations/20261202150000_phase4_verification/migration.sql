-- CreateEnum
CREATE TYPE "VerificationOutcome" AS ENUM ('VERIFIED', 'MISMATCH', 'NOT_FOUND', 'FAILED', 'PENDING', 'PROVIDER_ERROR', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('VERIFIED', 'MISMATCH', 'NOT_FOUND', 'FAILED', 'PENDING', 'PROVIDER_ERROR');

-- CreateEnum
CREATE TYPE "ProviderEnvironment" AS ENUM ('SANDBOX', 'LIVE');

-- CreateEnum
CREATE TYPE "AttemptSource" AS ENUM ('MANUAL', 'RECHECK', 'API');

-- CreateEnum
CREATE TYPE "ReviewState" AS ENUM ('NONE', 'FLAGGED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReviewActionType" AS ENUM ('NOTE', 'FLAG', 'UNFLAG', 'REJECT', 'REOPEN', 'RECHECK');

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "provider_code" TEXT NOT NULL,
    "environment" "ProviderEnvironment" NOT NULL,
    "transaction_reference" TEXT NOT NULL,
    "status" "TransactionStatus" NOT NULL,
    "expected_amount" DECIMAL(18,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "expected_receiving_account_id" TEXT,
    "expected_receiver_account" TEXT NOT NULL,
    "external_order_id" TEXT,
    "customer_reference" TEXT,
    "provider_status" TEXT,
    "actual_amount" DECIMAL(18,2),
    "actual_currency" CHAR(3),
    "paid_at" TIMESTAMP(3),
    "receiver_account" TEXT,
    "receiver_name" TEXT,
    "payer_name" TEXT,
    "provider_evidence_ref" TEXT,
    "amount_match" BOOLEAN,
    "currency_match" BOOLEAN,
    "receiver_match" BOOLEAN,
    "verified_attempt_id" TEXT,
    "verified_at" TIMESTAMP(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_attempt_count" INTEGER NOT NULL DEFAULT 0,
    "review_state" "ReviewState" NOT NULL DEFAULT 'NONE',
    "processing_lock_until" TIMESTAMP(3),
    "last_checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_attempts" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "submitted_by_id" TEXT,
    "source" "AttemptSource" NOT NULL,
    "outcome" "VerificationOutcome" NOT NULL,
    "reason" TEXT NOT NULL,
    "expected_amount" DECIMAL(18,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "expected_receiver_account" TEXT NOT NULL,
    "external_order_id" TEXT,
    "customer_reference" TEXT,
    "provider_status" TEXT,
    "actual_amount" DECIMAL(18,2),
    "actual_currency" CHAR(3),
    "paid_at" TIMESTAMP(3),
    "receiver_account" TEXT,
    "provider_evidence_ref" TEXT,
    "provider_error_code" TEXT,
    "provider_latency_ms" INTEGER,
    "checks" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transaction_review_actions" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "transaction_id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "action" "ReviewActionType" NOT NULL,
    "note" TEXT,
    "from_state" "ReviewState" NOT NULL,
    "to_state" "ReviewState" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_review_actions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_verified_attempt_id_key" ON "payment_transactions"("verified_attempt_id");

-- CreateIndex
CREATE INDEX "payment_transactions_business_id_created_at_idx" ON "payment_transactions"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "payment_transactions_business_id_status_idx" ON "payment_transactions"("business_id", "status");

-- CreateIndex
CREATE INDEX "payment_transactions_business_id_external_order_id_idx" ON "payment_transactions"("business_id", "external_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_business_id_provider_code_transaction__key" ON "payment_transactions"("business_id", "provider_code", "transaction_reference");

-- CreateIndex
CREATE INDEX "verification_attempts_business_id_created_at_idx" ON "verification_attempts"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "verification_attempts_business_id_outcome_idx" ON "verification_attempts"("business_id", "outcome");

-- CreateIndex
CREATE INDEX "verification_attempts_transaction_id_created_at_idx" ON "verification_attempts"("transaction_id", "created_at");

-- CreateIndex
CREATE INDEX "transaction_review_actions_transaction_id_created_at_idx" ON "transaction_review_actions"("transaction_id", "created_at");

-- CreateIndex
CREATE INDEX "transaction_review_actions_business_id_created_at_idx" ON "transaction_review_actions"("business_id", "created_at");

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_expected_receiving_account_id_fkey" FOREIGN KEY ("expected_receiving_account_id") REFERENCES "receiving_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_attempts" ADD CONSTRAINT "verification_attempts_submitted_by_id_fkey" FOREIGN KEY ("submitted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_review_actions" ADD CONSTRAINT "transaction_review_actions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_review_actions" ADD CONSTRAINT "transaction_review_actions_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transaction_review_actions" ADD CONSTRAINT "transaction_review_actions_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ─── Hand-written integrity rules ──────────────────────────────────────────

-- 1. Verification attempts are immutable evidence. The only permitted UPDATE
--    is the ON DELETE SET NULL cascade clearing submitted_by_id.
CREATE OR REPLACE FUNCTION verification_attempts_immutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'verification_attempts are immutable (delete blocked)';
  END IF;
  IF (to_jsonb(NEW) - 'submitted_by_id') IS DISTINCT FROM (to_jsonb(OLD) - 'submitted_by_id')
     OR (NEW.submitted_by_id IS NOT NULL AND NEW.submitted_by_id IS DISTINCT FROM OLD.submitted_by_id) THEN
    RAISE EXCEPTION 'verification_attempts are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER verification_attempts_no_update
  BEFORE UPDATE OR DELETE ON "verification_attempts"
  FOR EACH ROW EXECUTE FUNCTION verification_attempts_immutable();

-- 2. A transaction may only be VERIFIED when it references a provider-confirmed
--    VERIFIED attempt of the same transaction, and a verified transaction can
--    never be downgraded or re-pointed. No application path (including manual
--    review) can bypass this.
CREATE OR REPLACE FUNCTION payment_transactions_verified_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.status = 'VERIFIED' THEN
    IF NEW.status <> 'VERIFIED' THEN
      RAISE EXCEPTION 'a VERIFIED transaction cannot change status';
    END IF;
    IF NEW.verified_attempt_id IS DISTINCT FROM OLD.verified_attempt_id THEN
      RAISE EXCEPTION 'verified_attempt_id cannot change once verified';
    END IF;
  END IF;
  IF NEW.status = 'VERIFIED' AND NOT EXISTS (
    SELECT 1 FROM "verification_attempts" a
    WHERE a.id = NEW.verified_attempt_id
      AND a.transaction_id = NEW.id
      AND a.outcome = 'VERIFIED'
  ) THEN
    RAISE EXCEPTION 'status VERIFIED requires a provider-confirmed VERIFIED attempt';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER payment_transactions_verified_guard
  BEFORE INSERT OR UPDATE ON "payment_transactions"
  FOR EACH ROW EXECUTE FUNCTION payment_transactions_verified_guard();

-- 3. Manual review actions are an append-only log.
CREATE OR REPLACE FUNCTION transaction_review_actions_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'transaction_review_actions are append-only (delete blocked)';
  END IF;
  IF (to_jsonb(NEW) - 'actor_user_id') IS DISTINCT FROM (to_jsonb(OLD) - 'actor_user_id')
     OR (NEW.actor_user_id IS NOT NULL AND NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id) THEN
    RAISE EXCEPTION 'transaction_review_actions are append-only';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER transaction_review_actions_no_update
  BEFORE UPDATE OR DELETE ON "transaction_review_actions"
  FOR EACH ROW EXECUTE FUNCTION transaction_review_actions_append_only();
