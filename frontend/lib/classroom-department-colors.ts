import type { CSSProperties } from "react";

/**
 * Department colors for Daily Timeline tiles.
 *
 * IMPORTANT: Tailwind in this project only scans `app/` + `components/`
 * (`globals.css` uses `@source`). Utility classes defined only in `lib/`
 * are purged and never appear. Tile fills therefore use **inline CSS**
 * via `--dept-rgb` + `.timeline-dept-tile` in globals.css.
 */
export type DepartmentTimelineTone = {
  label: string;
  /** Space-separated RGB channels, e.g. "14 165 233" for CSS `rgb(var(--dept-rgb) / a)`. */
  rgb: string;
};

const BY_CODE: Record<string, DepartmentTimelineTone> = {
  EEE: { label: "EEE", rgb: "14 165 233" }, // sky-500
  ME: { label: "ME", rgb: "99 102 241" }, // indigo-500
  BUS: { label: "Business", rgb: "16 185 129" }, // emerald-500
  FIN: { label: "Finance", rgb: "245 158 11" }, // amber-500
  MKT: { label: "Marketing", rgb: "244 63 94" }, // rose-500
  DI: { label: "DI", rgb: "139 92 246" }, // violet-500
  "ADM-LOG": { label: "Admin & Logistics", rgb: "100 116 139" }, // slate-500
  HR: { label: "HR", rgb: "217 70 239" }, // fuchsia-500
  SOE: { label: "School of Engineering", rgb: "6 182 212" }, // cyan-500
  ADM: { label: "Admission", rgb: "20 184 166" }, // teal-500
  REG: { label: "Registrar", rgb: "249 115 22" }, // orange-500
  COO: { label: "COO Office", rgb: "244 183 0" }, // brand gold
  RND: { label: "R&D", rgb: "132 204 22" }, // lime-500
  LIB: { label: "Library", rgb: "59 130 246" }, // blue-500
  CIV: { label: "Civil", rgb: "120 113 108" }, // stone-500
};

const BY_NAME: Record<string, string> = {
  eee: "EEE",
  me: "ME",
  "mechanical engineering": "ME",
  business: "BUS",
  finance: "FIN",
  marketing: "MKT",
  "digital infrastructure": "DI",
  "admin & logistic": "ADM-LOG",
  "admin & logistics": "ADM-LOG",
  hr: "HR",
  "school of engineering": "SOE",
  "student admission": "ADM",
  registrar: "REG",
  "industry relations, affiliations & student support (coo office)": "COO",
  "research & development": "RND",
  library: "LIB",
  "civil & construction": "CIV",
};

const DEFAULT_TONE: DepartmentTimelineTone = {
  label: "Other",
  rgb: "34 76 148", // brand steel #224c94
};

function resolveCode(department: {
  code?: string | null;
  name?: string | null;
}): string | null {
  const code = department.code?.trim().toUpperCase();
  if (code && BY_CODE[code]) return code;
  const nameKey = department.name?.trim().toLowerCase() ?? "";
  if (nameKey && BY_NAME[nameKey]) return BY_NAME[nameKey];
  if (code) return code;
  return null;
}

export function departmentTimelineTone(department: {
  code?: string | null;
  name?: string | null;
}): DepartmentTimelineTone {
  const code = resolveCode(department);
  if (code && BY_CODE[code]) return BY_CODE[code];
  return {
    ...DEFAULT_TONE,
    label: department.code?.trim() || department.name?.trim() || "Other",
  };
}

/** Inline style vars for a timeline booking tile. */
export function departmentTileStyle(
  tone: DepartmentTimelineTone,
  layout: { left: string; width: string },
): CSSProperties {
  return {
    left: layout.left,
    width: layout.width,
    ["--dept-rgb" as string]: tone.rgb,
  };
}

/** Stable legend order for known campus departments. */
export const DEPARTMENT_TIMELINE_LEGEND: DepartmentTimelineTone[] = [
  BY_CODE.EEE!,
  BY_CODE.ME!,
  BY_CODE.BUS!,
  BY_CODE.FIN!,
  BY_CODE.MKT!,
  BY_CODE.DI!,
  BY_CODE.COO!,
  BY_CODE.LIB!,
  BY_CODE["ADM-LOG"]!,
  BY_CODE.HR!,
];
