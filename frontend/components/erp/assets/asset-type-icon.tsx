import {
  AirVent,
  Archive,
  Armchair,
  Cpu,
  HardDrive,
  Keyboard,
  Laptop,
  MemoryStick,
  Monitor,
  Mouse,
  Package,
  Palette,
  Printer,
  Ruler,
  Snowflake,
  Sofa,
  Sparkles,
  Table2,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { SpecIconKey } from "@/lib/assets";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /laptop|notebook/i, icon: Laptop },
  { match: /desktop|pc|tower/i, icon: Cpu },
  { match: /monitor|display|screen/i, icon: Monitor },
  { match: /keyboard/i, icon: Keyboard },
  { match: /mouse/i, icon: Mouse },
  { match: /printer|toner|scanner/i, icon: Printer },
  { match: /desk|table/i, icon: Table2 },
  { match: /chair|aeron/i, icon: Armchair },
  { match: /sofa|couch/i, icon: Sofa },
  { match: /cabinet|drawer|filing/i, icon: Archive },
  { match: /air.?condition|ac\b|split/i, icon: AirVent },
];

export function resolveAssetTypeIcon(type?: string | null): LucideIcon {
  if (!type) return Package;
  return TYPE_ICONS.find((row) => row.match.test(type))?.icon ?? Package;
}

const SPEC_ICONS: Record<SpecIconKey, LucideIcon> = {
  cpu: Cpu,
  memory: MemoryStick,
  storage: HardDrive,
  monitor: Monitor,
  ruler: Ruler,
  tag: Tag,
  palette: Palette,
  printer: Printer,
  snowflake: Snowflake,
  package: Package,
  sparkles: Sparkles,
};

export function resolveSpecIcon(iconKey: SpecIconKey): LucideIcon {
  return SPEC_ICONS[iconKey] ?? Sparkles;
}

export function AssetTypeIcon({
  type,
  className,
  iconClassName,
}: {
  type?: string | null;
  className?: string;
  iconClassName?: string;
}) {
  const Icon = resolveAssetTypeIcon(type);
  return (
    <span
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#071b3c] to-[#224c94] text-white shadow-sm",
        className,
      )}
    >
      <Icon className={cn("size-5", iconClassName)} aria-hidden />
    </span>
  );
}
