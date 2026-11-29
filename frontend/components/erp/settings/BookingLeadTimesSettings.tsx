"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { WriteButton } from "@/components/erp/WriteButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useUpdateBookingLeadTimes } from "@/hooks/use-settings";
import type { DashboardView } from "@/lib/dashboard-view";
import { cn } from "@/lib/utils";

type Unit = "hours" | "days";

const HOURS_PER_DAY = 24;
const MAX_GENERATOR_HOURS = 24 * 60;
const MAX_OTHER_HOURS = 24 * 14;

function wholeNumber(raw: string) {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  return Number(trimmed);
}

function toGeneratorHours(unit: Unit, raw: string) {
  const value = wholeNumber(raw);
  if (value === null) return null;
  const hours = unit === "days" ? value * HOURS_PER_DAY : value;
  if (hours > MAX_GENERATOR_HOURS) return null;
  return hours;
}

export function BookingLeadTimesSettings({
  actorView,
  generatorHours,
  otherHours,
  classroomHours,
  loading,
  loadError,
}: {
  actorView: DashboardView;
  generatorHours: number;
  otherHours: number;
  classroomHours: number;
  loading: boolean;
  loadError: boolean;
}) {
  const updateLeadTimes = useUpdateBookingLeadTimes();
  const [unit, setUnit] = useState<Unit>("days");
  const [generator, setGenerator] = useState("4");
  const [other, setOther] = useState("2");
  const [classroom, setClassroom] = useState("0");

  useEffect(() => {
    if (generatorHours > 0 && generatorHours % HOURS_PER_DAY === 0) {
      setUnit("days");
      setGenerator(String(generatorHours / HOURS_PER_DAY));
    } else {
      setUnit("hours");
      setGenerator(String(generatorHours));
    }
    setOther(String(otherHours));
    setClassroom(String(classroomHours));
  }, [generatorHours, otherHours, classroomHours]);

  const switchUnit = (next: Unit) => {
    if (next === unit) return;
    const hours = toGeneratorHours(unit, generator);
    if (hours === null) {
      toast.error("Enter a whole number before changing the generator unit");
      return;
    }
    if (next === "days") {
      setGenerator(String(Math.round(hours / HOURS_PER_DAY)));
    } else {
      setGenerator(String(hours));
    }
    setUnit(next);
  };

  const save = async () => {
    const generatorLeadTimeHours = toGeneratorHours(unit, generator);
    const otherFacilityLeadTimeHours = wholeNumber(other);
    const classroomLeadTimeHours = wholeNumber(classroom);

    if (
      generatorLeadTimeHours === null ||
      otherFacilityLeadTimeHours === null ||
      classroomLeadTimeHours === null
    ) {
      toast.error("Lead times must be whole numbers");
      return;
    }
    if (otherFacilityLeadTimeHours > MAX_OTHER_HOURS || classroomLeadTimeHours > MAX_OTHER_HOURS) {
      toast.error("Other facilities and classrooms can be at most 14 days (336 hours)");
      return;
    }

    try {
      await updateLeadTimes.mutateAsync({
        generatorLeadTimeHours,
        otherFacilityLeadTimeHours,
        classroomLeadTimeHours,
        actorRole: actorView,
      });
    } catch {
      // Toast comes from the mutation onError.
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md dark:border-border dark:bg-card/90">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-sans text-sm font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Booking lead times
          </h2>
          <p className="mt-1 max-w-xl font-sans text-xs text-slate-500 dark:text-slate-400">
            How far ahead a booking must be made. Generator can be entered in hours or days.
            Saving copies the generator value onto Generator, and the other value onto every
            remaining facility type. Classroom lead time can stay at 0. DI only.
          </p>
        </div>
        <WriteButton
          type="button"
          pending={updateLeadTimes.isPending}
          disabled={loading || loadError}
          onClick={() => save()}
          className="btn-primary h-9 rounded-lg px-4 text-sm font-medium transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 cursor-pointer"
        >
          {updateLeadTimes.isPending ? "Saving…" : "Save lead times"}
        </WriteButton>
      </div>

      {loadError ? (
        <p className="font-sans text-sm text-rose-700 dark:text-rose-300">
          Could not load booking lead times.
        </p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <div>
            <Label htmlFor="generator-lead" className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Generator
            </Label>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              Default 4 days (96 hours).
            </p>
            <div className="mt-4 flex gap-2">
              <Input
                id="generator-lead"
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                disabled={loading}
                value={generator}
                onChange={(event) => setGenerator(event.target.value)}
              />
              <div className="flex shrink-0 rounded-lg border border-slate-200 p-0.5 dark:border-border">
                {(["hours", "days"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    disabled={loading}
                    onClick={() => switchUnit(option)}
                    className={cn(
                      "rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors",
                      unit === option
                        ? "bg-navy text-navy-foreground"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <Label htmlFor="other-lead" className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Other facilities
            </Label>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              Hours. Default 2. Applies to every type except Generator.
            </p>
            <Input
              id="other-lead"
              className="mt-4"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              disabled={loading}
              value={other}
              onChange={(event) => setOther(event.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="classroom-lead" className="font-sans text-sm font-bold text-slate-900 dark:text-slate-100">
              Classroom
            </Label>
            <p className="mt-1 font-sans text-xs text-slate-500 dark:text-slate-400">
              Hours. Optional. Default 0.
            </p>
            <Input
              id="classroom-lead"
              className="mt-4"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              disabled={loading}
              value={classroom}
              onChange={(event) => setClassroom(event.target.value)}
            />
          </div>
        </div>
      )}
    </section>
  );
}
