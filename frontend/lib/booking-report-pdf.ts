import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  bookingReasonText,
  bookingWindowOnDate,
  colomboDateKey,
  extraSeatsNote,
  formatDateHeading,
  formatMinutes,
  projectorReasonText,
  type BookingRecord,
} from "@/lib/bookings";
import { buildPdfFilename } from "@/lib/pdf-filename";
import {
  PDF_MUTED,
  PDF_NAVY,
  PDF_TEXT,
  drawPdfFooter,
  drawPdfLetterhead,
} from "@/lib/pdf-letterhead";
import { formatStaffCardName } from "@/lib/users";

function formatDurationMinutes(minutes: number): string {
  if (minutes <= 0) return "0m";
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

function safeReason(booking: BookingRecord): string {
  const raw = bookingReasonText(booking);
  if (!raw) return "—";
  if (/hr resignation discussion/i.test(raw)) return "HR Meeting";
  return raw;
}

function formatTimeRangeWithDuration(booking: BookingRecord, dateKey?: string): string {
  if (dateKey) {
    const win = bookingWindowOnDate(booking, dateKey);
    if (win) {
      const mins = Math.max(0, win.endMin - win.startMin);
      return `${formatMinutes(win.startMin)} – ${formatMinutes(win.endMin)}\n(${formatDurationMinutes(mins)})`;
    }
  }
  const start = new Date(booking.startDateTime);
  const end = new Date(booking.endDateTime);
  const mins = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60_000));
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Colombo",
    hour: "numeric",
    minute: "2-digit",
  });
  return `${fmt.format(start)} – ${fmt.format(end)}\n(${formatDurationMinutes(mins)})`;
}

function conductionPeopleText(booking: BookingRecord): string {
  const people = booking.bookedFor ?? booking.linkedClassroomBooking?.bookedFor ?? [];
  if (people.length === 0) return formatStaffCardName(booking.user);
  return people.map((entry) => formatStaffCardName(entry.user)).join(", ");
}

function facilityRequirementsText(booking: BookingRecord): string {
  const parts: string[] = [];
  const linked = (booking.linkedFacilities ?? []).filter(
    (item) => item.status === "CONFIRMED" && item.facilityType?.name,
  );
  for (const item of linked) {
    const label = item.facilityType!.name;
    parts.push(item.quantity > 1 ? `${label} x${item.quantity}` : label);
  }
  const proj = projectorReasonText(booking);
  if (proj) {
    parts.push(`Projector (${proj})`);
  }
  return parts.length > 0 ? parts.join("\n") : "—";
}

export async function downloadClassroomBookingsPdf(input: {
  date: string;
  bookings: BookingRecord[];
  logoUrl?: string | null;
  userFilterLabel?: string | null;
}) {
  const confirmed = input.bookings
    .filter((b) => b.status === "CONFIRMED" && b.type === "CLASSROOM")
    .sort((a, b) => {
      const timeCmp = a.startDateTime.localeCompare(b.startDateTime);
      if (timeCmp !== 0) return timeCmp;
      const locCmp = (a.classroom?.location ?? "").localeCompare(
        b.classroom?.location ?? "",
      );
      if (locCmp !== 0) return locCmp;
      return (a.classroom?.name ?? "").localeCompare(b.classroom?.name ?? "");
    });

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const headingDate = formatDateHeading(input.date);

  const startY = await drawPdfLetterhead(doc, {
    title: "Classroom Bookings Report",
    dateLine: headingDate,
    logoUrl: input.logoUrl,
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_TEXT);
  const summaryParts = [
    `Date: ${input.date}`,
    `Total Bookings: ${confirmed.length}`,
    input.userFilterLabel ? `User Filter: ${input.userFilterLabel}` : null,
  ].filter(Boolean);
  doc.text(summaryParts.join("   |   "), 14, startY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text("All times in Asia/Colombo (UTC+05:30)", 14, startY + 5);

  const body =
    confirmed.length > 0
      ? confirmed.map((booking, index) => {
          const building = booking.classroom?.location ?? "—";
          const room = booking.classroom?.name ?? "—";
          const dept = booking.department?.name ?? "—";
          const bookedBy = `${formatStaffCardName(booking.user)}\n(${dept})`;
          const conduction = conductionPeopleText(booking);
          const extra = extraSeatsNote(booking.seatCount, booking.classroom?.seats);
          const seatLine =
            booking.seatCount != null
              ? `${booking.seatCount} seat${booking.seatCount === 1 ? "" : "s"}${extra ? ` (${extra})` : ""}`
              : "—";
          const reasonLine = safeReason(booking);
          return [
            String(index + 1),
            formatTimeRangeWithDuration(booking, input.date),
            `${building}\n${room}`,
            bookedBy,
            conduction,
            `${seatLine}\n${reasonLine}`,
            facilityRequirementsText(booking),
          ];
        })
      : [["—", "No confirmed classroom bookings on this date", "", "", "", "", ""]];

  autoTable(doc, {
    startY: startY + 9,
    head: [
      [
        "#",
        "Time & Duration",
        "Building & Classroom",
        "Booked By",
        "Conduction Person(s)",
        "Seats & Reason",
        "Other Facility Requirements",
      ],
    ],
    body,
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: PDF_TEXT,
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 34 },
      2: { cellWidth: 40 },
      3: { cellWidth: 42 },
      4: { cellWidth: 48 },
      5: { cellWidth: 46 },
      6: { cellWidth: 50 },
    },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawPdfFooter(doc, {
      leftText: "SCOT Campus · Classroom Bookings Report",
      page,
      pageCount,
    });
  }

  doc.save(
    buildPdfFilename("scot-classroom-bookings", input.date, input.userFilterLabel),
  );
}

export async function downloadFacilityBookingsPdf(input: {
  from: string;
  to: string;
  facilityLabel: string;
  bookings: BookingRecord[];
  logoUrl?: string | null;
}) {
  const confirmed = input.bookings
    .filter((b) => b.status === "CONFIRMED" && b.type === "FACILITY")
    .sort((a, b) => {
      const timeCmp = a.startDateTime.localeCompare(b.startDateTime);
      if (timeCmp !== 0) return timeCmp;
      return (a.facilityType?.name ?? "").localeCompare(
        b.facilityType?.name ?? "",
      );
    });

  const totalUnits = confirmed.reduce((sum, b) => sum + (b.quantity ?? 1), 0);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const rangeLabel =
    input.from === input.to
      ? formatDateHeading(input.from)
      : `${input.from} to ${input.to}`;

  const startY = await drawPdfLetterhead(doc, {
    title: "Facility Bookings Report",
    dateLine: rangeLabel,
    logoUrl: input.logoUrl,
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_TEXT);
  doc.text(
    [
      `Facility: ${input.facilityLabel}`,
      `Date Range: ${input.from} – ${input.to}`,
      `Total Bookings: ${confirmed.length}`,
      `Total Units: ${totalUnits}`,
    ].join("   |   "),
    14,
    startY,
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...PDF_MUTED);
  doc.text("All times in Asia/Colombo (UTC+05:30)", 14, startY + 5);

  const body =
    confirmed.length > 0
      ? confirmed.map((booking, index) => {
          const bookingDate = colomboDateKey(new Date(booking.startDateTime));
          const facilityName = booking.facilityType?.name ?? "Facility";
          const qty = booking.quantity ?? 1;
          const facilityCell = qty > 1 ? `${facilityName} (x${qty})` : facilityName;
          const linkedRoom = booking.linkedClassroomBooking?.classroom;
          const usageCell = linkedRoom
            ? `${linkedRoom.location}\n${linkedRoom.name}`
            : "Standalone";
          const dept =
            booking.department?.name ??
            booking.linkedClassroomBooking?.department?.name ??
            "—";
          const bookedBy = `${formatStaffCardName(booking.user)}\n(${dept})`;
          const conduction = conductionPeopleText(booking);
          return [
            String(index + 1),
            bookingDate,
            formatTimeRangeWithDuration(booking),
            facilityCell,
            usageCell,
            bookedBy,
            conduction,
            safeReason(booking),
          ];
        })
      : [["—", "No confirmed facility bookings for this filter & date range", "", "", "", "", "", ""]];

  autoTable(doc, {
    startY: startY + 9,
    head: [
      [
        "#",
        "Date",
        "Time & Duration",
        "Facility & Qty",
        "Building & Classroom",
        "Booked By",
        "Conduction Person(s)",
        "Reason",
      ],
    ],
    body,
    theme: "grid",
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: PDF_TEXT,
      valign: "top",
      overflow: "linebreak",
    },
    headStyles: {
      fillColor: PDF_NAVY,
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 8,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: "center" },
      1: { cellWidth: 23 },
      2: { cellWidth: 33 },
      3: { cellWidth: 36 },
      4: { cellWidth: 38 },
      5: { cellWidth: 40 },
      6: { cellWidth: 44 },
      7: { cellWidth: 46 },
    },
    margin: { left: 14, right: 14, bottom: 16 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    drawPdfFooter(doc, {
      leftText: "SCOT Campus · Facility Bookings Report",
      page,
      pageCount,
    });
  }

  doc.save(
    buildPdfFilename(
      "scot-facility-bookings",
      input.facilityLabel !== "All facilities" ? input.facilityLabel : null,
      `${input.from}-to-${input.to}`,
    ),
  );
}
