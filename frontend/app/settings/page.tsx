import type { Metadata } from "next";
import { UploadSettings } from "@/components/erp/settings/UploadSettings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Configure photo and document upload limits for SCOT Campus ERP.",
};

export default function SettingsPage() {
  return <UploadSettings />;
}
