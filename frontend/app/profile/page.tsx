import type { Metadata } from "next";
import { Suspense } from "react";
import { MyProfile } from "@/components/erp/profile/MyProfile";

export const metadata: Metadata = {
  title: "My Profile",
  description: "View and update your SCOT Campus staff profile, files, letters, and assets.",
};

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl space-y-5">
          <div className="h-52 animate-pulse rounded-2xl bg-muted" />
          <div className="grid gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="h-36 animate-pulse rounded-2xl bg-muted" />
            ))}
          </div>
        </div>
      }
    >
      <MyProfile />
    </Suspense>
  );
}
