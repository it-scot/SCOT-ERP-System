"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Legacy route — Weekend lives on Classroom `?tab=weekend`. */
export default function ClassroomWeekendRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/classroom?tab=weekend");
  }, [router]);

  return (
    <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />
  );
}
