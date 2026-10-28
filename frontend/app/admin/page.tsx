import type { Metadata } from "next";
import { Admin } from "@/components/erp/Admin";

export const metadata: Metadata = {
  title: "HR & Assets",
  description: "Search and manage SCOT Campus employees and assigned assets.",
};

export default function AdminPage() {
  return <Admin />;
}
