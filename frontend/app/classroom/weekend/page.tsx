"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/erp/AppShell";
import { BookingDrawer } from "@/components/erp/classroom/BookingDrawer";
import { WeekendBookingsPanel } from "@/components/erp/classroom/WeekendBookingsPanel";
import { useDashboardView } from "@/components/erp/DashboardViewContext";
import { useDashboardActor } from "@/hooks/use-dashboard-actor";
import { useState } from "react";
import type { ClassroomBooking } from "@/lib/classroom";
import { AnimatePresence } from "framer-motion";

export default function ClassroomWeekendPage() {
  const router = useRouter();
  const { view, ready } = useDashboardView();
  const actor = useDashboardActor();
  const userId = actor.user?.id ?? null;
  const allowed = view === "DI" || view === "ADMIN_LOGISTICS";
  const [selected, setSelected] = useState<ClassroomBooking | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!allowed) router.replace("/classroom");
  }, [ready, allowed, router]);

  if (!ready || !userId || !allowed) {
    return (
      <div className="mx-auto max-w-7xl h-64 animate-pulse rounded-2xl bg-muted" />
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <PageHeader
        eyebrow={actor.workspace.eyebrow}
        title="Weekend Classroom Bookings"
      />
      <WeekendBookingsPanel
        actorUserId={userId}
        actorRole={view}
        onSelect={setSelected}
      />
      <AnimatePresence>
        {selected && (
          <BookingDrawer
            booking={selected}
            actorUserId={userId}
            actorRole={view}
            onClose={() => setSelected(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
