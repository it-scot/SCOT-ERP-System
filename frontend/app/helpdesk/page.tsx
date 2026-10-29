import type { Metadata } from "next";
import { Helpdesk } from "@/components/erp/Helpdesk";

export const metadata: Metadata = {
  title: "IT Helpdesk",
  description: "Track and raise IT support tickets for SCOT Campus.",
};

export default function HelpdeskPage() {
  return <Helpdesk />;
}
