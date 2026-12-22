export type DateLike =
  | Date
  | string
  | number
  | { toDate: () => Date }
  | { seconds: number; nanoseconds?: number }
  | { _seconds: number; _nanoseconds?: number }
  | null
  | undefined;

export interface IsoWeekDayInfo {
  dateStr: string;
  dayName: string;
  isToday: boolean;
}

export interface IsoWeekInfo {
  weekId: string;
  startDate: string;
  endDate: string;
  days: IsoWeekDayInfo[];
}

const DAY_NAMES_IT = [
  "Domenica",
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
] as const;

const ISO_DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/**
 * Converte qualsiasi rappresentazione temporale (Date, Timestamp Firestore client/admin,
 * plain object { seconds, nanoseconds } / { _seconds, _nanoseconds }, stringa YYYY-MM-DD,
 * ISO datetime o epoch ms) in una Date locale valida oppure null.
 * Le stringhe YYYY-MM-DD vengono parsate a mezzogiorno locale per evitare shift UTC+1/+2.
 */
export function toValidDate(val: unknown): Date | null {
  if (val === null || val === undefined || val === "") return null;

  if (val instanceof Date) {
    return Number.isFinite(val.getTime()) ? new Date(val.getTime()) : null;
  }

  if (typeof val === "object") {
    if ("toDate" in val && typeof (val as { toDate?: unknown }).toDate === "function") {
      try {
        const d = (val as { toDate: () => unknown }).toDate();
        if (d instanceof Date && Number.isFinite(d.getTime())) {
          return new Date(d.getTime());
        }
      } catch {
        return null;
      }
      return null;
    }

    const record = val as Record<string, unknown>;
    const rawSeconds =
      typeof record.seconds === "number"
        ? record.seconds
        : typeof record._seconds === "number"
        ? record._seconds
        : undefined;

    if (rawSeconds !== undefined && Number.isFinite(rawSeconds)) {
      const rawNanos =
        typeof record.nanoseconds === "number"
          ? record.nanoseconds
          : typeof record._nanoseconds === "number"
          ? record._nanoseconds
          : 0;
      const ms = rawSeconds * 1000 + Math.floor((Number.isFinite(rawNanos) ? rawNanos : 0) / 1e6);
      const d = new Date(ms);
      return Number.isFinite(d.getTime()) ? d : null;
    }

    return null;
  }

  if (typeof val === "number") {
    if (!Number.isFinite(val)) return null;
    const d = new Date(val);
    return Number.isFinite(d.getTime()) ? d : null;
  }

  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return null;

    const dateOnlyMatch = ISO_DATE_ONLY_RE.exec(trimmed);
    if (dateOnlyMatch) {
      const year = Number(dateOnlyMatch[1]);
      const month = Number(dateOnlyMatch[2]);
      const day = Number(dateOnlyMatch[3]);
      if (month < 1 || month > 12 || day < 1 || day > 31) return null;

      const localNoon = new Date(year, month - 1, day, 12, 0, 0, 0);
      if (
        localNoon.getFullYear() !== year ||
        localNoon.getMonth() !== month - 1 ||
        localNoon.getDate() !== day
      ) {
        return null;
      }
      return localNoon;
    }

    const parsed = new Date(trimmed);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  return null;
}

/**
 * Formatta una Date nel formato YYYY-MM-DD usando esclusivamente i componenti locali
 * (mai toISOString().split("T")[0]).
 */
export function formatLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Differenza in giorni di calendario (target - from) calcolata in UTC-midnight sui
 * componenti locali, completamente immune alle transizioni DST (23h / 25h).
 */
export function diffCalendarDays(targetDate: Date, fromDate: Date = new Date()): number {
  const targetUtc = Date.UTC(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate()
  );
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  return Math.round((targetUtc - fromUtc) / MS_PER_DAY);
}

/**
 * Aggiunge N mesi a una data evitando overflow di fine mese
 * (es. 31 gennaio + 1 mese -> 28/29 febbraio, non 3 marzo).
 */
export function addMonthsClamped(baseDate: Date, months: number): Date {
  const totalMonths = baseDate.getFullYear() * 12 + baseDate.getMonth() + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(baseDate.getDate(), maxDay);

  return new Date(
    targetYear,
    targetMonth,
    clampedDay,
    baseDate.getHours(),
    baseDate.getMinutes(),
    baseDate.getSeconds(),
    baseDate.getMilliseconds()
  );
}

/**
 * Calcola l'ID settimana ISO-8601 (es. "2026-W01") usando l'anno del giovedì ISO
 * ed espone i 7 giorni locali da lunedì a domenica.
 */
export function getIsoWeekInfo(
  baseDate: Date = new Date(),
  referenceNow: Date = new Date()
): IsoWeekInfo {
  const local = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    12,
    0,
    0,
    0
  );
  const jsDay = local.getDay(); // 0=Dom, 1=Lun..6=Sab
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;

  const monday = new Date(local);
  monday.setDate(local.getDate() + diffToMonday);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  // Giovedì della settimana corrente (ISO-8601 determina anno e numero settimana dal giovedì)
  const thursday = new Date(
    Date.UTC(monday.getFullYear(), monday.getMonth(), monday.getDate() + 3)
  );
  const isoYear = thursday.getUTCFullYear();

  const jan4 = new Date(Date.UTC(isoYear, 0, 4));
  const jan4DayNr = (jan4.getUTCDay() + 6) % 7; // 0=Lun..6=Dom
  const week1Thursday = new Date(Date.UTC(isoYear, 0, 4 - jan4DayNr + 3));
  const weekNumber =
    1 + Math.round((thursday.getTime() - week1Thursday.getTime()) / (7 * MS_PER_DAY));
  const weekId = `${isoYear}-W${String(weekNumber).padStart(2, "0")}`;

  const todayStr = formatLocalISODate(referenceNow);
  const days: IsoWeekDayInfo[] = [];

  for (let i = 0; i < 7; i++) {
    const curr = new Date(monday);
    curr.setDate(monday.getDate() + i);
    const dateStr = formatLocalISODate(curr);
    days.push({
      dateStr,
      dayName: DAY_NAMES_IT[curr.getDay()] ?? "Lunedì",
      isToday: dateStr === todayStr,
    });
  }

  return {
    weekId,
    startDate: formatLocalISODate(monday),
    endDate: formatLocalISODate(sunday),
    days,
  };
}
