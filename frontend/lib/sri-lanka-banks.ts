/** Major Sri Lankan banks for staff payroll / personal info (A–Z). */
export const SRI_LANKA_BANKS = [
  "Amana Bank",
  "Bank of Ceylon",
  "Cargills Bank",
  "Commercial Bank",
  "DFCC Bank",
  "Hatton National Bank",
  "National Development Bank",
  "National Savings Bank",
  "Nations Trust Bank",
  "Pan Asia Bank",
  "People's Bank",
  "Sampath Bank",
  "Seylan Bank",
  "Union Bank",
] as const;

export type SriLankaBank = (typeof SRI_LANKA_BANKS)[number];
