import type { Metadata } from "next";
import { HomeDashboard } from "@/components/erp/HomeDashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Role-specific workspace overview for SCOT Campus staff.",
};

export default function HomePage() {
  return <HomeDashboard />;
}
