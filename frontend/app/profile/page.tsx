import type { Metadata } from "next";
import { MyProfile } from "@/components/erp/profile/MyProfile";

export const metadata: Metadata = {
  title: "My Profile",
  description: "View and update your SCOT Campus staff profile, files, and letters.",
};

export default function ProfilePage() {
  return <MyProfile />;
}
