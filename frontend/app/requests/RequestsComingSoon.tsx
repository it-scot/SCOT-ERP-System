"use client";

import { Inbox } from "lucide-react";
import { ComingSoon } from "@/components/erp/coming-soon/ComingSoon";

export function RequestsComingSoon() {
  return <ComingSoon eyebrow="Requests" icon={Inbox} />;
}
