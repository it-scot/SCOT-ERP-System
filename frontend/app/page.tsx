import type { Metadata } from "next";
import { Dashboard } from "@/components/erp/Dashboard";

export const metadata: Metadata = {
  title: "Employee Overview",
  description: "Your shift, live fingerprint attendance and quick actions at SCOT Campus.",
};

export default function HomePage() {
  return <Dashboard />;
}
