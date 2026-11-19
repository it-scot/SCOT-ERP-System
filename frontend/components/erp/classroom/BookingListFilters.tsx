"use client";

import { RotateCcw } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { SearchableBookerSelect } from "@/components/erp/classroom/SearchableBookerSelect";
import { SearchableRoomSelect } from "@/components/erp/classroom/SearchableRoomSelect";
import type {
  ClassroomBookingStatus,
  ClassroomPerson,
  ClassroomRoom,
} from "@/lib/classroom";
import { cn } from "@/lib/utils";

const filterSelect =
  "h-9 rounded-lg border border-slate-200/80 bg-white/90 px-3 text-xs text-slate-700 outline-none focus:ring-2 focus:ring-ring dark:border-border dark:bg-card/90 dark:text-slate-200";

export type BookingListFilterState = {
  status: ClassroomBookingStatus | "ALL";
  from: string;
  to: string;
  bookerId: string;
  roomId: string;
};

export function BookingListFilters({
  value,
  onChange,
  bookers,
  rooms,
  bookersLoading,
  roomsLoading,
}: {
  value: BookingListFilterState;
  onChange: (next: BookingListFilterState) => void;
  bookers: ClassroomPerson[];
  rooms: ClassroomRoom[];
  bookersLoading?: boolean;
  roomsLoading?: boolean;
}) {
  const hasActive =
    value.status !== "ALL" ||
    Boolean(value.from) ||
    Boolean(value.to) ||
    Boolean(value.bookerId) ||
    Boolean(value.roomId);

  const clear = () =>
    onChange({
      status: "ALL",
      from: "",
      to: "",
      bookerId: "",
      roomId: "",
    });

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-3 shadow-sm dark:border-border dark:bg-card/90 sm:p-4">
      <div className="flex flex-wrap items-end gap-2 sm:gap-3">
        <div className="w-full min-w-[8.5rem] flex-1 sm:max-w-[10rem]">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            From
          </label>
          <DatePicker
            value={value.from}
            onChange={(from) => onChange({ ...value, from })}
            className={cn(filterSelect, "w-full")}
          />
        </div>
        <div className="w-full min-w-[8.5rem] flex-1 sm:max-w-[10rem]">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            To
          </label>
          <DatePicker
            value={value.to}
            onChange={(to) => onChange({ ...value, to })}
            min={value.from || undefined}
            className={cn(filterSelect, "w-full")}
          />
        </div>
        <div className="w-full min-w-[11rem] flex-[1.2] sm:max-w-[14rem]">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Booker
          </label>
          <SearchableBookerSelect
            bookers={bookers}
            value={value.bookerId}
            onChange={(bookerId) => onChange({ ...value, bookerId })}
            loading={bookersLoading}
          />
        </div>
        <div className="w-full min-w-[11rem] flex-[1.2] sm:max-w-[14rem]">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Room
          </label>
          <SearchableRoomSelect
            rooms={rooms}
            value={value.roomId}
            onChange={(roomId) => onChange({ ...value, roomId })}
            loading={roomsLoading}
          />
        </div>
        <div className="w-full min-w-[8rem] flex-1 sm:max-w-[10rem]">
          <label className="mb-1 block text-[11px] font-medium text-slate-500">
            Status
          </label>
          <select
            value={value.status}
            onChange={(e) =>
              onChange({
                ...value,
                status: e.target.value as ClassroomBookingStatus | "ALL",
              })
            }
            className={cn(filterSelect, "w-full")}
          >
            <option value="ALL">All statuses</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <button
          type="button"
          onClick={clear}
          disabled={!hasActive}
          className={cn(
            "btn-outline inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium",
            "disabled:cursor-not-allowed disabled:opacity-40",
          )}
        >
          <RotateCcw className="size-3.5" />
          Clear
        </button>
      </div>
    </div>
  );
}
