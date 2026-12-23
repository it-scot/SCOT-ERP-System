import type { Metadata } from "next";
import { UploadSettings } from "@/components/erp/settings/UploadSettings";

export const metadata: Metadata = {
  title: "Settings",
  description: "Configure upload limits, booking lead times, role limits, and working shifts for SCOT Campus UMS.",
};

export default function SettingsPage() {
  return <UploadSettings />;
}
