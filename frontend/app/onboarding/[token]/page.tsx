import type { Metadata } from "next";
import { PublicOnboardingForm } from "@/components/erp/onboarding/PublicOnboardingForm";

export const metadata: Metadata = {
  title: "Employee onboarding",
  description: "Submit joining documents for SCOT Campus.",
};

export default async function PublicOnboardingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PublicOnboardingForm token={token} />;
}
