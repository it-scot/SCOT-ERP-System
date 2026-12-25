import {
  AirVent,
  Archive,
  Armchair,
  Briefcase,
  Cast,
  Cpu,
  HardDrive,
  Headphones,
  Keyboard,
  Laptop,
  MapPin,
  MemoryStick,
  Monitor,
  Mouse,
  Package,
  Palette,
  Phone,
  Printer,
  Projector,
  Radio,
  Ruler,
  Smartphone,
  Snowflake,
  Sofa,
  Sparkles,
  Table2,
  Tag,
  Wifi,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { SpecIconKey } from "@/lib/assets";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Array<{ match: RegExp; icon: LucideIcon }> = [
  { match: /charger|adapter|power/i, icon: Zap },
  { match: /bag|backpack|case/i, icon: Briefcase },
  { match: /laptop|notebook/i, icon: Laptop },
  { match: /desktop|pc|tower/i, icon: Cpu },
  { match: /monitor|display|screen/i, icon: Monitor },
  { match: /keyboard/i, icon: Keyboard },
  { match: /mouse/i, icon: Mouse },
  { match: /headset|headphone|earphone|mic/i, icon: Headphones },
  { match: /mobile|phone|handset/i, icon: Smartphone },
  { match: /\bsim\b/i, icon: Radio },
  { match: /chromecast|cast|dongle/i, icon: Cast },
  { match: /projector/i, icon: Projector },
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
  phone: Phone,
  wifi: Wifi,
  power: Zap,
  pin: MapPin,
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
