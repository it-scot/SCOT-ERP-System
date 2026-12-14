import type { Metadata } from "next";
import { ComingSoon } from "@/components/erp/coming-soon/ComingSoon";

export const metadata: Metadata = {
  title: "Library",
  description: "The campus library is under development.",
};

export default function LibraryPage() {
  return <ComingSoon eyebrow="Library" animationSrc="/lottie/library.lottie" />;
}
