import { addDays, format, parseISO } from "date-fns";

import type { DatePickerPreset } from "./date-picker";

export const defaultPresets: DatePickerPreset[] = [
  { label: "Hoje", getDate: () => new Date() },
  { label: "Amanhã", getDate: () => addDays(new Date(), 1) },
  { label: "Em 7 dias", getDate: () => addDays(new Date(), 7) },
  { label: "Em 30 dias", getDate: () => addDays(new Date(), 30) },
];

export function toDate(val?: Date | string): Date | undefined {
  if (!val) return undefined;
  if (val instanceof Date) return isNaN(val.getTime()) ? undefined : val;
  try {
    const parsed = parseISO(val);
    return isNaN(parsed.getTime()) ? undefined : parsed;
  } catch {
    return undefined;
  }
}

export function formatYmd(d: Date): string {
  return format(d, "yyyy-MM-dd");
}
