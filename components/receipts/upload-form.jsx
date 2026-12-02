"use client";

import { Camera, FileUp, Loader2, ShieldCheck, UploadCloud } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FormMessage } from "@/components/forms/form-message";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,application/pdf";

/**
 * Receipt uploader: drag & drop, file picker, or the phone camera. Uses XHR
 * for upload progress. Client checks are only for quick feedback — the
 * server validates the actual file content.
 */
export function UploadForm({ maxBytes }) {
  const router = useRouter();
  const fileInput = useRef(null);
  const cameraInput = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [progress, setProgress] = useState(null);
  const [stage, setStage] = useState(null);
  const [error, setError] = useState(null);

  function send(file) {
    setError(null);
    if (!file) return;
    if (file.size > maxBytes) {
      setError(
        `That file is ${(file.size / 1_000_000).toFixed(1)} MB — the limit is ${(maxBytes / 1_000_000).toFixed(0)} MB.`,
      );
      return;
    }
    const body = new FormData();
    body.append("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/receipts");
    xhr.responseType = "json";
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.upload.onload = () => setStage("Scanning and reading the receipt…");
    xhr.onload = () => {
      const res = xhr.response ?? {};
      if (xhr.status === 201) {
        router.push(`/dashboard/receipts/${res.receiptId}`);
        return;
      }
      setProgress(null);
      setStage(null);
      if (xhr.status === 422 && res.receiptId) setError(`Rejected: ${res.reason}`);
      else setError(res.message ?? "Upload failed. Please try again.");
    };
    xhr.onerror = () => {
      setProgress(null);
      setStage(null);
      setError("Network error — the receipt was not uploaded.");
    };
    setProgress(0);
    setStage("Uploading…");
    xhr.send(body);
  }

  const busy = progress !== null;

  return (
    <div className="space-y-5">
      {error && <FormMessage variant="destructive" message={error} />}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!busy) send(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "bg-surface flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors",
          dragging && "border-brand bg-brand-soft/50",
        )}
      >
        {busy ? (
          <div className="w-full max-w-xs space-y-3" role="status" aria-live="polite">
            <Loader2 className="text-brand mx-auto size-8 animate-spin" aria-hidden="true" />
            <p className="text-sm font-medium">{stage}</p>
            <div className="bg-muted h-2 overflow-hidden rounded-full">
              <div
                className="bg-brand h-full rounded-full transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <>
            <UploadCloud className="text-brand size-10" aria-hidden="true" />
            <p className="mt-4 font-medium">Drop a receipt here</p>
            <p className="text-muted-foreground mt-1 text-sm">
              JPEG, PNG or PDF · up to {(maxBytes / 1_000_000).toFixed(0)} MB
            </p>
            <div className="mt-6 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button type="button" variant="brand" onClick={() => fileInput.current?.click()}>
                <FileUp /> Choose file
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => cameraInput.current?.click()}
                className="sm:hidden"
              >
                <Camera /> Take photo
              </Button>
            </div>
          </>
        )}
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          aria-label="Choose receipt file"
          data-testid="receipt-file"
          onChange={(e) => send(e.target.files?.[0])}
        />
        <input
          ref={cameraInput}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          aria-label="Take a photo of the receipt"
          onChange={(e) => send(e.target.files?.[0])}
        />
      </div>
      <p className="text-muted-foreground flex items-start gap-2 text-xs">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        Files are checked by content, scanned for malware and stored encrypted. Originals are
        deleted automatically after the retention period. Reading a receipt is not proof of payment
        — the provider confirms every payment.
      </p>
    </div>
  );
}
