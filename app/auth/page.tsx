import type { Metadata } from "next";
import { Suspense } from "react";
import AuthForm from "@/views/AuthForm";

export const metadata: Metadata = {
  title: "Sign in — Video Speed Reader",
  description: "Sign in or create your Video Speed Reader account.",
};

export default function Page() {
  // AuthForm reads ?mode=signup via useSearchParams, which needs a Suspense boundary.
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AuthForm />
    </Suspense>
  );
}
