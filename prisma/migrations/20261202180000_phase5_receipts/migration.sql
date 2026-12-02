-- CreateEnum
CREATE TYPE "ReceiptStatus" AS ENUM ('REJECTED', 'PROCESSING', 'NEEDS_REVIEW', 'READY', 'SUBMITTED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ReceiptEventType" AS ENUM ('UPLOADED', 'FILE_REJECTED', 'SCAN_PASSED', 'SCAN_FAILED', 'OCR_COMPLETED', 'OCR_FAILED', 'FIELD_CORRECTED', 'SUBMITTED', 'DISMISSED', 'REPROCESSED', 'FILE_PURGED');

-- AlterEnum
ALTER TYPE "AttemptSource" ADD VALUE 'RECEIPT';

-- CreateTable
CREATE TABLE "receipts" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "uploaded_by_id" TEXT,
    "status" "ReceiptStatus" NOT NULL,
    "original_filename" TEXT NOT NULL,
    "mime_type" TEXT,
    "size_bytes" INTEGER NOT NULL,
    "page_count" INTEGER,
    "sha256" TEXT NOT NULL,
    "storage_key" TEXT,
    "page_keys" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "storage_driver" TEXT,
    "retention_until" TIMESTAMP(3),
    "file_deleted_at" TIMESTAMP(3),
    "rejection_reason" TEXT,
    "scan_engine" TEXT,
    "scan_result" TEXT,
    "scan_detail" TEXT,
    "ocr_engine" TEXT,
    "ocr_text" TEXT,
    "ocr_confidence" DOUBLE PRECISION,
    "ocr_completed_at" TIMESTAMP(3),
    "extracted" JSONB,
    "corrections" JSONB,
    "review_reasons" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "transaction_id" TEXT,
    "attempt_id" TEXT,
    "submitted_at" TIMESTAMP(3),
    "dismissed_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "receipt_events" (
    "id" TEXT NOT NULL,
    "business_id" TEXT NOT NULL,
    "receipt_id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "type" "ReceiptEventType" NOT NULL,
    "detail" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipt_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "receipts_attempt_id_key" ON "receipts"("attempt_id");

-- CreateIndex
CREATE INDEX "receipts_business_id_created_at_idx" ON "receipts"("business_id", "created_at");

-- CreateIndex
CREATE INDEX "receipts_business_id_status_idx" ON "receipts"("business_id", "status");

-- CreateIndex
CREATE INDEX "receipts_business_id_sha256_idx" ON "receipts"("business_id", "sha256");

-- CreateIndex
CREATE INDEX "receipts_retention_until_idx" ON "receipts"("retention_until");

-- CreateIndex
CREATE INDEX "receipt_events_receipt_id_created_at_idx" ON "receipt_events"("receipt_id", "created_at");

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "verification_attempts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_events" ADD CONSTRAINT "receipt_events_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_events" ADD CONSTRAINT "receipt_events_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "receipt_events" ADD CONSTRAINT "receipt_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Hand-written: receipt history is append-only (only the ON DELETE SET NULL
-- cascade clearing actor_user_id is allowed).
CREATE OR REPLACE FUNCTION receipt_events_append_only() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'receipt_events are append-only (delete blocked)';
  END IF;
  IF (to_jsonb(NEW) - 'actor_user_id') IS DISTINCT FROM (to_jsonb(OLD) - 'actor_user_id')
     OR (NEW.actor_user_id IS NOT NULL AND NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id) THEN
    RAISE EXCEPTION 'receipt_events are append-only';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER receipt_events_no_update
  BEFORE UPDATE OR DELETE ON "receipt_events"
  FOR EACH ROW EXECUTE FUNCTION receipt_events_append_only();

-- Hand-written: a receipt's attempt must belong to its transaction and business.
CREATE OR REPLACE FUNCTION receipts_attempt_consistency() RETURNS trigger AS $$
BEGIN
  IF NEW.attempt_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "verification_attempts" a
    WHERE a.id = NEW.attempt_id AND a.transaction_id = NEW.transaction_id AND a.business_id = NEW.business_id
  ) THEN
    RAISE EXCEPTION 'receipt attempt must belong to the receipt''s transaction and business';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER receipts_attempt_consistency
  BEFORE INSERT OR UPDATE OF attempt_id, transaction_id ON "receipts"
  FOR EACH ROW EXECUTE FUNCTION receipts_attempt_consistency();
