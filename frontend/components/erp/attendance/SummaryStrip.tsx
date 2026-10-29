export function SummaryStrip({
  summary,
}: {
  summary: {
    present: number;
    late: number;
    absent: number;
    onLeave: number;
    totalOtHours: number;
    offDayPunches: number;
  };
}) {
  const items = [
    { label: "Present", value: summary.present },
    { label: "Late", value: summary.late },
    { label: "Absent", value: summary.absent },
    { label: "On leave", value: summary.onLeave },
    { label: "OT hours", value: summary.totalOtHours.toFixed(1) },
    { label: "Off-day punches", value: summary.offDayPunches },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-2xl border border-slate-200/80 bg-white/90 px-4 py-3 shadow-sm dark:border-border dark:bg-card/90"
        >
          <p className="font-sans text-[11px] text-slate-500 dark:text-slate-400">{item.label}</p>
          <p className="font-sans text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}
