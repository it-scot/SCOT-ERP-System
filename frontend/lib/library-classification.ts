import type { LucideIcon } from "lucide-react";
import {
  Atom,
  BookOpenText,
  Brain,
  Cpu,
  Feather,
  Globe2,
  Landmark,
  Languages,
  Palette,
  Scale,
  Wrench,
} from "lucide-react";

export type DeweyTheme = {
  /** Soft pastel badge used on book cards and detail views */
  badge: string;
  /** Compact monospace DDC code pill inside a category tag */
  codeBadge: string;
  /** Inactive quick-filter pill hover/border accent */
  pillIdle: string;
  /** Active quick-filter pill */
  pillActive: string;
  /** Gradient accent bar or icon container */
  iconBg: string;
  /** Subtle dot indicator */
  dot: string;
};

export type DeweyCategoryDefinition = {
  code: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  theme: DeweyTheme;
  classes: readonly string[];
};

export const DEWEY_CATEGORIES: readonly DeweyCategoryDefinition[] = [
  {
    code: "000",
    label: "000 - Computer Science, Information & General Works",
    shortLabel: "Computer Science & Info",
    icon: Cpu,
    theme: {
      badge:
        "border-indigo-200/90 bg-indigo-50 text-indigo-800 dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-200",
      codeBadge:
        "bg-indigo-600 text-white dark:bg-indigo-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/70 dark:border-border dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/40",
      pillActive:
        "border-indigo-600 bg-indigo-600 text-white shadow-sm dark:border-indigo-400 dark:bg-indigo-500 dark:text-white",
      iconBg:
        "bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300",
      dot: "bg-indigo-500",
    },
    classes: [
      "000 - Computer Science, Knowledge & Systems",
      "010 - Bibliographies",
      "020 - Library & Information Sciences",
      "030 - Encyclopedias & Books of Facts",
      "040 - Unassigned",
      "050 - Magazines, Journals & Serials",
      "060 - Associations, Organizations & Museums",
      "070 - News Media, Journalism & Publishing",
      "080 - Quotations",
      "090 - Manuscripts & Rare Books",
    ],
  },
  {
    code: "100",
    label: "100 - Philosophy & Psychology",
    shortLabel: "Philosophy & Psychology",
    icon: Brain,
    theme: {
      badge:
        "border-violet-200/90 bg-violet-50 text-violet-800 dark:border-violet-800/80 dark:bg-violet-950/60 dark:text-violet-200",
      codeBadge:
        "bg-violet-600 text-white dark:bg-violet-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-violet-300 hover:bg-violet-50/70 dark:border-border dark:text-slate-200 dark:hover:border-violet-700 dark:hover:bg-violet-950/40",
      pillActive:
        "border-violet-600 bg-violet-600 text-white shadow-sm dark:border-violet-400 dark:bg-violet-500 dark:text-white",
      iconBg:
        "bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300",
      dot: "bg-violet-500",
    },
    classes: [
      "100 - Philosophy",
      "110 - Metaphysics",
      "120 - Epistemology",
      "130 - Parapsychology & Occultism",
      "140 - Philosophical Schools of Thought",
      "150 - Psychology",
      "160 - Logic",
      "170 - Ethics",
      "180 - Ancient, Medieval & Eastern Philosophy",
      "190 - Modern Western Philosophy",
    ],
  },
  {
    code: "200",
    label: "200 - Religion",
    shortLabel: "Religion",
    icon: Landmark,
    theme: {
      badge:
        "border-amber-200/90 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-200",
      codeBadge:
        "bg-amber-600 text-white dark:bg-amber-500 dark:text-slate-950",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-amber-300 hover:bg-amber-50/70 dark:border-border dark:text-slate-200 dark:hover:border-amber-700 dark:hover:bg-amber-950/40",
      pillActive:
        "border-amber-600 bg-amber-600 text-white shadow-sm dark:border-amber-400 dark:bg-amber-500 dark:text-slate-950",
      iconBg:
        "bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300",
      dot: "bg-amber-500",
    },
    classes: [
      "200 - Religion",
      "210 - Philosophy & Theory of Religion",
      "220 - The Bible",
      "230 - Christianity & Christian Theology",
      "240 - Christian Practice & Observance",
      "250 - Christian Pastoral Practice & Religious Orders",
      "260 - Christian Organization, Social Work & Worship",
      "270 - History of Christianity",
      "280 - Christian Denominations",
      "290 - Other Religions",
    ],
  },
  {
    code: "300",
    label: "300 - Social Sciences",
    shortLabel: "Social Sciences",
    icon: Scale,
    theme: {
      badge:
        "border-sky-200/90 bg-sky-50 text-sky-800 dark:border-sky-800/80 dark:bg-sky-950/60 dark:text-sky-200",
      codeBadge: "bg-sky-600 text-white dark:bg-sky-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-sky-300 hover:bg-sky-50/70 dark:border-border dark:text-slate-200 dark:hover:border-sky-700 dark:hover:bg-sky-950/40",
      pillActive:
        "border-sky-600 bg-sky-600 text-white shadow-sm dark:border-sky-400 dark:bg-sky-500 dark:text-white",
      iconBg: "bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300",
      dot: "bg-sky-500",
    },
    classes: [
      "300 - Social Sciences, Sociology & Anthropology",
      "310 - Statistics",
      "320 - Political Science",
      "330 - Economics",
      "340 - Law",
      "350 - Public Administration & Military Science",
      "360 - Social Problems & Social Services",
      "370 - Education",
      "380 - Commerce, Communications & Transportation",
      "390 - Customs, Etiquette & Folklore",
    ],
  },
  {
    code: "400",
    label: "400 - Language",
    shortLabel: "Language",
    icon: Languages,
    theme: {
      badge:
        "border-teal-200/90 bg-teal-50 text-teal-800 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-200",
      codeBadge: "bg-teal-600 text-white dark:bg-teal-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-teal-300 hover:bg-teal-50/70 dark:border-border dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/40",
      pillActive:
        "border-teal-600 bg-teal-600 text-white shadow-sm dark:border-teal-400 dark:bg-teal-500 dark:text-white",
      iconBg:
        "bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300",
      dot: "bg-teal-500",
    },
    classes: [
      "400 - Language",
      "410 - Linguistics",
      "420 - English & Old English Languages",
      "430 - German & Related Languages",
      "440 - French & Related Languages",
      "450 - Italian, Romanian & Related Languages",
      "460 - Spanish & Portuguese Languages",
      "470 - Latin & Italic Languages",
      "480 - Classical & Modern Greek Languages",
      "490 - Other Languages",
    ],
  },
  {
    code: "500",
    label: "500 - Science",
    shortLabel: "Science",
    icon: Atom,
    theme: {
      badge:
        "border-emerald-200/90 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-200",
      codeBadge:
        "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/70 dark:border-border dark:text-slate-200 dark:hover:border-emerald-700 dark:hover:bg-emerald-950/40",
      pillActive:
        "border-emerald-600 bg-emerald-600 text-white shadow-sm dark:border-emerald-400 dark:bg-emerald-500 dark:text-white",
      iconBg:
        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300",
      dot: "bg-emerald-500",
    },
    classes: [
      "500 - Science",
      "510 - Mathematics",
      "520 - Astronomy",
      "530 - Physics",
      "540 - Chemistry",
      "550 - Earth Sciences & Geology",
      "560 - Fossils & Prehistoric Life",
      "570 - Life Sciences & Biology",
      "580 - Plants (Botany)",
      "590 - Animals (Zoology)",
    ],
  },
  {
    code: "600",
    label: "600 - Technology",
    shortLabel: "Technology",
    icon: Wrench,
    theme: {
      badge:
        "border-blue-200/90 bg-blue-50 text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-200",
      codeBadge: "bg-blue-600 text-white dark:bg-blue-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 dark:border-border dark:text-slate-200 dark:hover:border-blue-700 dark:hover:bg-blue-950/40",
      pillActive:
        "border-blue-600 bg-blue-600 text-white shadow-sm dark:border-blue-400 dark:bg-blue-500 dark:text-white",
      iconBg:
        "bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300",
      dot: "bg-blue-500",
    },
    classes: [
      "600 - Technology",
      "610 - Medicine & Health",
      "620 - Engineering",
      "630 - Agriculture",
      "640 - Home & Family Management",
      "650 - Management & Public Relations",
      "660 - Chemical Engineering",
      "670 - Manufacturing",
      "680 - Manufacture for Specific Uses",
      "690 - Building & Construction",
    ],
  },
  {
    code: "700",
    label: "700 - Arts & Recreation",
    shortLabel: "Arts & Recreation",
    icon: Palette,
    theme: {
      badge:
        "border-rose-200/90 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-200",
      codeBadge: "bg-rose-600 text-white dark:bg-rose-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-rose-300 hover:bg-rose-50/70 dark:border-border dark:text-slate-200 dark:hover:border-rose-700 dark:hover:bg-rose-950/40",
      pillActive:
        "border-rose-600 bg-rose-600 text-white shadow-sm dark:border-rose-400 dark:bg-rose-500 dark:text-white",
      iconBg:
        "bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300",
      dot: "bg-rose-500",
    },
    classes: [
      "700 - Arts",
      "710 - Landscaping & Area Planning",
      "720 - Architecture",
      "730 - Sculpture, Ceramics & Metalwork",
      "740 - Drawing & Decorative Arts",
      "750 - Painting",
      "760 - Graphic Arts",
      "770 - Photography & Computer Art",
      "780 - Music",
      "790 - Sports, Games & Entertainment",
    ],
  },
  {
    code: "800",
    label: "800 - Literature",
    shortLabel: "Literature",
    icon: Feather,
    theme: {
      badge:
        "border-fuchsia-200/90 bg-fuchsia-50 text-fuchsia-800 dark:border-fuchsia-800/80 dark:bg-fuchsia-950/60 dark:text-fuchsia-200",
      codeBadge:
        "bg-fuchsia-600 text-white dark:bg-fuchsia-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-fuchsia-300 hover:bg-fuchsia-50/70 dark:border-border dark:text-slate-200 dark:hover:border-fuchsia-700 dark:hover:bg-fuchsia-950/40",
      pillActive:
        "border-fuchsia-600 bg-fuchsia-600 text-white shadow-sm dark:border-fuchsia-400 dark:bg-fuchsia-500 dark:text-white",
      iconBg:
        "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/70 dark:text-fuchsia-300",
      dot: "bg-fuchsia-500",
    },
    classes: [
      "800 - Literature, Rhetoric & Criticism",
      "810 - American Literature in English",
      "820 - English & Old English Literatures",
      "830 - German & Related Literatures",
      "840 - French & Related Literatures",
      "850 - Italian, Romanian & Related Literatures",
      "860 - Spanish & Portuguese Literatures",
      "870 - Latin & Italic Literatures",
      "880 - Classical & Modern Greek Literatures",
      "890 - Other Literatures",
    ],
  },
  {
    code: "900",
    label: "900 - History & Geography",
    shortLabel: "History & Geography",
    icon: Globe2,
    theme: {
      badge:
        "border-orange-200/90 bg-orange-50 text-orange-800 dark:border-orange-800/80 dark:bg-orange-950/60 dark:text-orange-200",
      codeBadge:
        "bg-orange-600 text-white dark:bg-orange-500 dark:text-white",
      pillIdle:
        "border-slate-200/90 bg-card text-slate-700 hover:border-orange-300 hover:bg-orange-50/70 dark:border-border dark:text-slate-200 dark:hover:border-orange-700 dark:hover:bg-orange-950/40",
      pillActive:
        "border-orange-600 bg-orange-600 text-white shadow-sm dark:border-orange-400 dark:bg-orange-500 dark:text-white",
      iconBg:
        "bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300",
      dot: "bg-orange-500",
    },
    classes: [
      "900 - History",
      "910 - Geography & Travel",
      "920 - Biography & Genealogy",
      "930 - History of Ancient World (to ca. 499)",
      "940 - History of Europe",
      "950 - History of Asia",
      "960 - History of Africa",
      "970 - History of North America",
      "980 - History of South America",
      "990 - History of Other Areas",
    ],
  },
] as const;

export const LIBRARY_DEWEY_CATEGORY_LABELS = DEWEY_CATEGORIES.map(
  (c) => c.label,
);

export const DEFAULT_DEWEY_CATEGORY = DEWEY_CATEGORIES[0].label;

export const FALLBACK_DEWEY_THEME: DeweyTheme = {
  badge:
    "border-slate-200/90 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200",
  codeBadge: "bg-slate-600 text-white dark:bg-slate-500 dark:text-white",
  pillIdle:
    "border-slate-200/90 bg-card text-slate-700 hover:border-slate-300 hover:bg-muted dark:border-border dark:text-slate-200",
  pillActive:
    "border-navy bg-navy text-white shadow-sm dark:border-gold dark:bg-gold dark:text-navy",
  iconBg: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  dot: "bg-slate-400",
};

const CATEGORY_BY_CODE = new Map<string, DeweyCategoryDefinition>(
  DEWEY_CATEGORIES.map((c) => [c.code, c]),
);

const CATEGORY_BY_LABEL_LOWER = new Map<string, DeweyCategoryDefinition>(
  DEWEY_CATEGORIES.map((c) => [c.label.toLowerCase(), c]),
);

/** Splits a label like "620 - Engineering" into { code: "620", title: "Engineering" }. */
export function splitDeweyLabel(value: string | null | undefined): {
  code: string | null;
  title: string;
} {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return { code: null, title: "" };
  const match = trimmed.match(/^(\d{3}(?:\.\d+)?)\s*[-–—:]\s*(.+)$/);
  if (match) {
    return { code: match[1]!, title: match[2]!.trim() };
  }
  return { code: null, title: trimmed };
}

/** Resolves a Dewey category definition by full label or leading 3-digit DDC code. */
export function getDeweyCategory(
  value: string | null | undefined,
): DeweyCategoryDefinition | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const byLabel = CATEGORY_BY_LABEL_LOWER.get(trimmed.toLowerCase());
  if (byLabel) return byLabel;
  const codeMatch = trimmed.match(/^(\d{3})\b/);
  if (codeMatch) {
    const hundred = `${codeMatch[1]![0]}00`;
    return CATEGORY_BY_CODE.get(hundred) ?? null;
  }
  return null;
}

export function getClassesForCategory(
  category: string | null | undefined,
): readonly string[] {
  return getDeweyCategory(category)?.classes ?? [];
}

export function getDeweyTheme(category: string | null | undefined): DeweyTheme {
  return getDeweyCategory(category)?.theme ?? FALLBACK_DEWEY_THEME;
}

export function getDeweyIcon(category: string | null | undefined): LucideIcon {
  return getDeweyCategory(category)?.icon ?? BookOpenText;
}
