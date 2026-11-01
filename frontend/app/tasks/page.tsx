import type { Metadata } from "next";
import { Suspense } from "react";
import { TasksWorkspace } from "@/components/erp/tasks/TasksWorkspace";

export const metadata: Metadata = {
  title: "Tasks",
  description: "Assign, track, and review department team tasks.",
};

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />}>
      <TasksWorkspace />
    </Suspense>
  );
}
