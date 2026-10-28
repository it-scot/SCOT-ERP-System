import type { Metadata } from "next";
import { StaffDirectory } from "@/components/erp/StaffDirectory";

export const metadata: Metadata = {
  title: "Staff",
  description: "Browse and manage SCOT Campus staff by name, role, and department.",
};

export default function StaffPage() {
  return <StaffDirectory />;
}
