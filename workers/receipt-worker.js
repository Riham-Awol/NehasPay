import { Worker } from "bullmq";
import IORedis from "ioredis";
import { env } from "@/lib/env";
import { QUEUE_NAMES, getQueue } from "@/lib/queue/queues";
import { processReceipt, purgeExpiredReceiptFiles } from "@/services/receipt.service";

/**
 * Background worker (RECEIPT_PROCESSING=queue):
 *   • receipt-ocr jobs  → processReceipt(businessId, receiptId)
 *   • hourly scheduler  → purgeExpiredReceiptFiles()
 *
 *   npm run worker            start the worker
 *   npm run receipts:purge    one-off retention purge (e.g. from cron)
 */

export function startReceiptWorker({ redisUrl = env.REDIS_URL, concurrency = 2 } = {}) {
  if (!redisUrl) throw new Error("REDIS_URL is required for the receipt worker");
  const connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
  const worker = new Worker(
    QUEUE_NAMES.RECEIPT_OCR,
    async (job) => {
      if (job.name === "purge-expired") return purgeExpiredReceiptFiles();
      const { businessId, receiptId } = job.data ?? {};
      if (typeof businessId !== "string" || typeof receiptId !== "string")
        throw new Error("invalid job payload");
      return processReceipt(businessId, receiptId);
    },
    { connection, concurrency },
  );
  worker.on("failed", (job, err) => console.error(`[worker] job ${job?.id} failed:`, err.message));
  return worker;
}

async function main() {
  if (process.argv[2] === "purge") {
    const result = await purgeExpiredReceiptFiles();
    console.info(`[purge] removed files of ${result.purged} receipt(s)`);
    process.exit(0);
  }
  const worker = startReceiptWorker();
  await getQueue(QUEUE_NAMES.RECEIPT_OCR).upsertJobScheduler(
    "purge-expired-hourly",
    { every: 60 * 60 * 1000 },
    { name: "purge-expired" },
  );
  console.info("[worker] receipt worker started");
  const stop = async () => {
    await worker.close();
    process.exit(0);
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}

if (process.env.PAYSURE_WORKER_ENTRY === "1") main();
