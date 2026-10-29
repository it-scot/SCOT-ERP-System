import type { Metadata } from "next";
import { UploadSettings } from "@/components/erp/settings/UploadSettings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Configure upload limits and the campus leave policy for SCOT Campus ERP.",
};

export default function SettingsPage() {
  return <UploadSettings />;
}
