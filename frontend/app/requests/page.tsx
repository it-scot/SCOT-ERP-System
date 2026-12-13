import type { Metadata } from "next";
import { RequestsComingSoon } from "./RequestsComingSoon";

export const metadata: Metadata = {
  title: "Requests",
  description: "Staff requests are under development.",
};

export default function RequestsPage() {
  return <RequestsComingSoon />;
}
