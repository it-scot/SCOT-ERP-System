import type { Metadata } from "next";
import { ComingSoon } from "@/components/erp/coming-soon/ComingSoon";

export const metadata: Metadata = {
  title: "Evaluation",
  description: "Staff evaluation is under development.",
};

export default function EvaluationPage() {
  return (
    <ComingSoon eyebrow="Evaluation" animationSrc="/lottie/evaluation.lottie" />
  );
}
