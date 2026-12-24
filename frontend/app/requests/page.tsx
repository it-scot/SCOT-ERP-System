import type { Metadata } from "next";
import { RequestsWorkspace } from "@/components/erp/requests/RequestsWorkspace";

export const metadata: Metadata = {
  title: "Requests",
  description: "Employment letters, HR meetings, and resignation offboarding.",
};

export default function RequestsPage() {
  return <RequestsWorkspace />;
}
