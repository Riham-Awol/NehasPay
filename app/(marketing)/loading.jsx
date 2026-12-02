import { LoadingState } from "@/components/shared/loading-state";

export default function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <LoadingState />
    </div>
  );
}
