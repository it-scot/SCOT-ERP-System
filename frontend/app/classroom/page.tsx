import type { Metadata } from "next";
import { Suspense } from "react";
import { ClassroomWorkspace } from "@/components/erp/classroom/ClassroomWorkspace";

export const metadata: Metadata = {
  title: "Classroom",
  description: "Book campus classrooms, view calendar, and manage rooms.",
};

export default function ClassroomPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />
      }
    >
      <ClassroomWorkspace />
    </Suspense>
  );
}
