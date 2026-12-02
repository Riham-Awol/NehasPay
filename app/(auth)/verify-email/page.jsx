import { CheckCircle2, XCircle } from "lucide-react";
import Link from "next/link";
import { AuthHeader } from "@/components/auth/auth-card-header";
import { Button } from "@/components/ui/button";
import { getRequestMetadata } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { verifyEmail } from "@/services/auth.service";

export const metadata = { title: "Verify email" };
export const dynamic = "force-dynamic";

export default async function VerifyEmailPage({ searchParams }) {
  const { token } = await searchParams;
  let error = null;
  try {
    await verifyEmail(typeof token === "string" ? token : "", await getRequestMetadata());
  } catch (e) {
    if (!(e instanceof AppError)) console.error(e);
    error = e instanceof AppError ? e.message : "We couldn't verify your email. Please try again.";
  }

  return (
    <div className="text-center">
      <div
        className={`mx-auto mb-5 flex size-14 items-center justify-center rounded-full ${error ? "bg-destructive/10 text-destructive" : "bg-success/12 text-success"}`}
      >
        {error ? (
          <XCircle className="size-7" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="size-7" aria-hidden="true" />
        )}
      </div>
      <AuthHeader
        title={error ? "Verification failed" : "Email verified"}
        description={error ?? "Your account is active. Sign in to continue to your dashboard."}
      />
      <Button variant="brand" asChild className="w-full">
        <Link href={error ? "/login" : "/login?verified=1"}>
          {error ? "Back to sign in" : "Sign in"}
        </Link>
      </Button>
    </div>
  );
}
