"use client";

import {
  AlertCircle,
  BookOpen,
  CalendarClock,
  ExternalLink,
  GraduationCap,
  Megaphone,
  RefreshCw,
  Users,
} from "lucide-react";
import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { GoogleClassroomIcon } from "@/components/erp/workspace/GoogleIcons";
import {
  useClassroomCourseDetail,
  useWorkspaceClassroom,
} from "@/hooks/use-workspace";
import {
  formatWorkspaceDateTime,
  type ClassroomActivity,
  type ClassroomCourse,
} from "@/lib/workspace";
import { cn } from "@/lib/utils";

function activityStatusBadge(status: ClassroomActivity["status"]) {
  switch (status) {
    case "DUE_TODAY":
      return {
        label: "Due Today",
        cls: "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800",
      };
    case "UPCOMING":
      return {
        label: "Upcoming",
        cls: "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-200 dark:border-blue-800",
      };
    case "PAST_DUE":
      return {
        label: "Past Due",
        cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
      };
    default:
      return {
        label: "No Due Date",
        cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
      };
  }
}

export function WorkspaceClassroomPanel({
  userId,
  onSyncClassroom,
  syncing,
}: {
  userId: string | null;
  onSyncClassroom: () => Promise<void>;
  syncing: boolean;
}) {
  const [selectedCourse, setSelectedCourse] = useState<ClassroomCourse | null>(null);
  const classroomQuery = useWorkspaceClassroom(userId, Boolean(userId));
  const detailQuery = useClassroomCourseDetail(userId, selectedCourse?.id ?? null);

  const courses = classroomQuery.data?.courses ?? [];
  const activities = classroomQuery.data?.activities ?? [];
  const permissionNotice = classroomQuery.data?.permissionNotice ?? null;

  const upcomingActivities = activities.filter(
    (a) => a.status === "UPCOMING" || a.status === "DUE_TODAY",
  );
  const otherActivities = activities.filter(
    (a) => a.status !== "UPCOMING" && a.status !== "DUE_TODAY",
  );

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900/80">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 dark:bg-emerald-950/50">
            <GoogleClassroomIcon className="size-6" />
          </span>
          <div>
            <h3 className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Google Classroom Courses &amp; Deadlines
            </h3>
            <p className="font-sans text-xs text-slate-500 dark:text-slate-400">
              Upcoming assignment deadlines sync automatically into your SCOT ERP Overview Calendar (in blue).
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={syncing || classroomQuery.isFetching}
          onClick={() => void onSyncClassroom()}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw
            className={cn(
              "size-3.5",
              (syncing || classroomQuery.isFetching) && "animate-spin",
            )}
          />
          Sync Classroom
        </button>
      </div>

      {permissionNotice && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <p>{permissionNotice}</p>
        </div>
      )}

      {classroomQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/60"
            />
          ))}
        </div>
      ) : classroomQuery.isError ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/80 p-6 text-center dark:border-rose-900 dark:bg-rose-950/40">
          <p className="text-sm font-semibold text-rose-800 dark:text-rose-200">
            Could not load Google Classroom
          </p>
          <p className="mt-1 text-xs text-rose-600 dark:text-rose-300">
            {classroomQuery.error instanceof Error
              ? classroomQuery.error.message
              : "Please check your Classroom permissions and try again."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          {/* Course Cards (2 cols on xl) */}
          <div className="space-y-3 xl:col-span-2">
            <div className="flex items-center justify-between">
              <h4 className="flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-slate-500">
                <GraduationCap className="size-4 text-blue-600" />
                Active Courses ({courses.length})
              </h4>
            </div>

            {courses.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white/60 px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900/40">
                <GoogleClassroomIcon className="mb-3 size-10 opacity-80" />
                <p className="font-sans text-sm font-semibold text-slate-800 dark:text-slate-100">
                  No active Google Classroom courses found
                </p>
                <p className="mt-1 max-w-md font-sans text-xs text-slate-500 dark:text-slate-400">
                  If you teach or are enrolled in Google Classroom courses under your connected Google account, they will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                {courses.map((course) => (
                  <div
                    key={course.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/85 bg-white p-4 shadow-xs transition hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h5 className="line-clamp-2 font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
                            {course.name}
                          </h5>
                          {(course.section || course.room) && (
                            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                              {[course.section, course.room]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase",
                            course.role === "TEACHER"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-200"
                              : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200",
                          )}
                        >
                          {course.role}
                        </span>
                      </div>

                      {course.description && (
                        <p className="mt-2 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">
                          {course.description}
                        </p>
                      )}

                      <div className="mt-3 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {course.enrollmentCode && (
                          <p>
                            Course Code:{" "}
                            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                              {course.enrollmentCode}
                            </span>
                          </p>
                        )}
                        {course.teachers.length > 0 && (
                          <p className="truncate">
                            Instructor:{" "}
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {course.teachers.map((t) => t.name).join(", ")}
                            </span>
                          </p>
                        )}
                        <p className="flex items-center gap-1.5">
                          <CalendarClock className="size-3.5 text-blue-500" />
                          <span>
                            {course.upcomingCount} upcoming{" "}
                            {course.upcomingCount === 1 ? "activity" : "activities"}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setSelectedCourse(course)}
                        className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        View Course Details
                      </button>
                      <a
                        href={course.alternateLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 dark:bg-blue-950/60 dark:text-blue-300"
                      >
                        Open
                        <ExternalLink className="size-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Upcoming Activities & Deadlines Column */}
          <div className="space-y-3">
            <h4 className="flex items-center gap-2 font-sans text-xs font-bold uppercase tracking-wider text-slate-500">
              <CalendarClock className="size-4 text-blue-600" />
              Upcoming Activities ({upcomingActivities.length})
            </h4>

            <div className="rounded-2xl border border-slate-200/85 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
              {upcomingActivities.length === 0 && otherActivities.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">
                  No assignments or coursework activities found.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {[...upcomingActivities, ...otherActivities.slice(0, 6)].map(
                    (activity) => {
                      const badge = activityStatusBadge(activity.status);
                      return (
                        <a
                          key={`${activity.courseId}:${activity.id}`}
                          href={activity.alternateLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 transition hover:border-blue-300 hover:bg-blue-50/30 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-blue-800"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="line-clamp-2 font-sans text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {activity.title}
                            </p>
                            <span
                              className={cn(
                                "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                                badge.cls,
                              )}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-[11px] font-medium text-blue-700 dark:text-blue-300">
                            {activity.courseName}
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                            <span>
                              {activity.dueAt
                                ? `Due ${formatWorkspaceDateTime(activity.dueAt)}`
                                : "No due date"}
                            </span>
                            <ExternalLink className="size-3 shrink-0 text-slate-400" />
                          </div>
                        </a>
                      );
                    },
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Course Detail Modal */}
      <Dialog
        open={Boolean(selectedCourse)}
        onOpenChange={(open) => !open && setSelectedCourse(null)}
      >
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl dark:border-slate-700 dark:bg-slate-900">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="size-4 text-blue-600" />
              {selectedCourse?.name}
            </DialogTitle>
            <DialogDescription>
              {[selectedCourse?.section, selectedCourse?.enrollmentCode ? `Code: ${selectedCourse.enrollmentCode}` : null]
                .filter(Boolean)
                .join(" · ") || "Google Classroom course overview"}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <div className="space-y-3 py-4">
              <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-28 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : detailQuery.isError ? (
            <p className="py-4 text-xs text-rose-600">
              Could not load course details. Open the course directly in Google Classroom.
            </p>
          ) : detailQuery.data ? (
            <div className="space-y-5 py-2">
              {/* Teachers & Students */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Users className="size-3.5 text-blue-600" />
                    Teachers ({detailQuery.data.teachers.length})
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {detailQuery.data.teachers.map((t, i) => (
                      <li key={i} className="truncate">
                        {t.name}
                        {t.email ? ` (${t.email})` : ""}
                      </li>
                    ))}
                    {detailQuery.data.teachers.length === 0 && (
                      <li className="text-slate-400">Not listed</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <GraduationCap className="size-3.5 text-emerald-600" />
                    Students ({detailQuery.data.students.length})
                  </p>
                  {detailQuery.data.rosterRestricted ? (
                    <p className="text-xs text-slate-500">
                      Student roster visibility is restricted for your Classroom role.
                    </p>
                  ) : detailQuery.data.students.length === 0 ? (
                    <p className="text-xs text-slate-400">No students listed.</p>
                  ) : (
                    <ul className="max-h-28 space-y-1 overflow-y-auto text-xs text-slate-600 dark:text-slate-300">
                      {detailQuery.data.students.slice(0, 20).map((s, i) => (
                        <li key={i} className="truncate">
                          {s.name}
                        </li>
                      ))}
                      {detailQuery.data.students.length > 20 && (
                        <li className="text-[11px] text-slate-400">
                          +{detailQuery.data.students.length - 20} more students
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              </div>

              {/* Assignments */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <CalendarClock className="size-3.5 text-blue-600" />
                  Coursework &amp; Deadlines ({detailQuery.data.activities.length})
                </p>
                {detailQuery.data.activities.length === 0 ? (
                  <p className="text-xs text-slate-400">No published coursework.</p>
                ) : (
                  <div className="space-y-2">
                    {detailQuery.data.activities.map((a) => (
                      <a
                        key={a.id}
                        href={a.alternateLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {a.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {a.dueAt
                              ? `Due ${formatWorkspaceDateTime(a.dueAt)}`
                              : "No due date"}
                          </p>
                        </div>
                        <ExternalLink className="size-3.5 shrink-0 text-slate-400" />
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* Announcements */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <Megaphone className="size-3.5 text-amber-600" />
                  Recent Announcements ({detailQuery.data.announcements.length})
                </p>
                {detailQuery.data.announcements.length === 0 ? (
                  <p className="text-xs text-slate-400">No recent announcements.</p>
                ) : (
                  <div className="space-y-2">
                    {detailQuery.data.announcements.slice(0, 6).map((ann) => (
                      <div
                        key={ann.id}
                        className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">
                          {ann.text}
                        </p>
                        <p className="mt-1.5 text-[11px] text-slate-400">
                          Posted {formatWorkspaceDateTime(ann.creationTime)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
