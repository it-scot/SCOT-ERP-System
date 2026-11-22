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
  "ADM-LOG": { label: "Admin & Logistics", rgb: "100 116 139" }, // slate-500
  BUS: { label: "Business Management", rgb: "16 185 129" }, // emerald-500
  CIV: { label: "C&C", rgb: "120 113 108" }, // stone-500
  COO: { label: "COO Office", rgb: "244 183 0" }, // brand gold
  CSUIT: { label: "C-Suit", rgb: "71 85 105" }, // slate-600
  DI: { label: "Digital Infrastructure", rgb: "139 92 246" }, // violet-500
  EEE: { label: "EEE", rgb: "14 165 233" }, // sky-500
  FIN: { label: "Finance", rgb: "245 158 11" }, // amber-500
  HR: { label: "HR", rgb: "217 70 239" }, // fuchsia-500
  MKT: { label: "Marketing", rgb: "244 63 94" }, // rose-500
  ME: { label: "Mechanical Engineering", rgb: "99 102 241" }, // indigo-500
  REG: { label: "Registrar", rgb: "249 115 22" }, // orange-500
  RND: { label: "Research & Development", rgb: "132 204 22" }, // lime-500
  SOE: { label: "School of Engineering", rgb: "6 182 212" }, // cyan-500
  ADM: { label: "Student Admission", rgb: "20 184 166" }, // teal-500
};

const BY_NAME: Record<string, string> = {
  "admin & logistic": "ADM-LOG",
  "admin & logistics": "ADM-LOG",
  business: "BUS",
  "business management": "BUS",
  "c&c": "CIV",
  "civil & construction": "CIV",
  "coo office": "COO",
  "industry relations, affiliations & student support (coo office)": "COO",
  "c-suit": "CSUIT",
  "digital infrastructure": "DI",
  eee: "EEE",
  finance: "FIN",
  hr: "HR",
  marketing: "MKT",
  me: "ME",
  "mechanical engineering": "ME",
  registrar: "REG",
  "research & development": "RND",
  "school of engineering": "SOE",
  "student admission": "ADM",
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

/** Stable legend order for known campus departments (alphabetical). */
export const DEPARTMENT_TIMELINE_LEGEND: DepartmentTimelineTone[] = [
  BY_CODE["ADM-LOG"]!,
  BY_CODE.BUS!,
  BY_CODE.CIV!,
  BY_CODE.COO!,
  BY_CODE.CSUIT!,
  BY_CODE.DI!,
  BY_CODE.EEE!,
  BY_CODE.FIN!,
  BY_CODE.HR!,
  BY_CODE.MKT!,
  BY_CODE.ME!,
  BY_CODE.REG!,
  BY_CODE.RND!,
  BY_CODE.SOE!,
  BY_CODE.ADM!,
];
