import { CustomHolidayItem, HolidayRegion } from './types';

export interface OfficialHoliday {
  dateIso: string; // YYYY-MM-DD
  name: string;
  isCustom?: boolean;
  id?: string;
}

export interface UpcomingHoliday extends OfficialHoliday {
  daysUntil: number;
}

interface FixedHolidayRule {
  mmdd: string; // MM-DD
  name: string;
}

const FIXED_HOLIDAYS_BY_REGION: Record<Exclude<HolidayRegion, 'custom'>, FixedHolidayRule[]> = {
  eg: [
    { mmdd: '01-07', name: 'عيد الميلاد المجيد' },
    { mmdd: '01-25', name: 'عيد الشرطة وثورة 25 يناير' },
    { mmdd: '04-25', name: 'عيد تحرير سيناء' },
    { mmdd: '05-01', name: 'عيد العمال' },
    { mmdd: '06-30', name: 'ثورة 30 يونيو' },
    { mmdd: '07-23', name: 'ثورة 23 يوليو' },
    { mmdd: '10-06', name: 'عيد القوات المسلحة (6 أكتوبر)' },
  ],
  sa: [
    { mmdd: '02-22', name: 'يوم التأسيس السعودي' },
    { mmdd: '09-23', name: 'اليوم الوطني السعودي' },
  ],
  ae: [
    { mmdd: '01-01', name: 'رأس السنة الميلادية' },
    { mmdd: '12-02', name: 'عيد الاتحاد الإماراتي' },
    { mmdd: '12-03', name: 'إجازة عيد الاتحاد الإماراتي' },
  ],
  kw: [
    { mmdd: '01-01', name: 'رأس السنة الميلادية' },
    { mmdd: '02-25', name: 'اليوم الوطني الكويتي' },
    { mmdd: '02-26', name: 'يوم التحرير الكويتي' },
  ],
};

// Movable Hijri / lunar holidays (2025–2028) — offline lookup table
const MOVABLE_HOLIDAYS_COMMON: OfficialHoliday[] = [
  // 2025
  { dateIso: '2025-03-30', name: 'أول أيام عيد الفطر المبارك' },
  { dateIso: '2025-03-31', name: 'ثاني أيام عيد الفطر المبارك' },
  { dateIso: '2025-04-01', name: 'ثالث أيام عيد الفطر المبارك' },
  { dateIso: '2025-06-05', name: 'وقفة عرفات' },
  { dateIso: '2025-06-06', name: 'أول أيام عيد الأضحى المبارك' },
  { dateIso: '2025-06-07', name: 'ثاني أيام عيد الأضحى المبارك' },
  { dateIso: '2025-06-08', name: 'ثالث أيام عيد الأضحى المبارك' },
  { dateIso: '2025-06-09', name: 'رابع أيام عيد الأضحى المبارك' },
  { dateIso: '2025-06-26', name: 'رأس السنة الهجرية' },
  { dateIso: '2025-09-04', name: 'المولد النبوي الشريف' },

  // 2026
  { dateIso: '2026-03-20', name: 'أول أيام عيد الفطر المبارك' },
  { dateIso: '2026-03-21', name: 'ثاني أيام عيد الفطر المبارك' },
  { dateIso: '2026-03-22', name: 'ثالث أيام عيد الفطر المبارك' },
  { dateIso: '2026-05-26', name: 'وقفة عرفات' },
  { dateIso: '2026-05-27', name: 'أول أيام عيد الأضحى المبارك' },
  { dateIso: '2026-05-28', name: 'ثاني أيام عيد الأضحى المبارك' },
  { dateIso: '2026-05-29', name: 'ثالث أيام عيد الأضحى المبارك' },
  { dateIso: '2026-05-30', name: 'رابع أيام عيد الأضحى المبارك' },
  { dateIso: '2026-06-16', name: 'رأس السنة الهجرية' },
  { dateIso: '2026-08-25', name: 'المولد النبوي الشريف' },

  // 2027
  { dateIso: '2027-03-09', name: 'أول أيام عيد الفطر المبارك' },
  { dateIso: '2027-03-10', name: 'ثاني أيام عيد الفطر المبارك' },
  { dateIso: '2027-03-11', name: 'ثالث أيام عيد الفطر المبارك' },
  { dateIso: '2027-05-15', name: 'وقفة عرفات' },
  { dateIso: '2027-05-16', name: 'أول أيام عيد الأضحى المبارك' },
  { dateIso: '2027-05-17', name: 'ثاني أيام عيد الأضحى المبارك' },
  { dateIso: '2027-05-18', name: 'ثالث أيام عيد الأضحى المبارك' },
  { dateIso: '2027-05-19', name: 'رابع أيام عيد الأضحى المبارك' },
  { dateIso: '2027-06-06', name: 'رأس السنة الهجرية' },
  { dateIso: '2027-08-15', name: 'المولد النبوي الشريف' },

  // 2028
  { dateIso: '2028-02-26', name: 'أول أيام عيد الفطر المبارك' },
  { dateIso: '2028-02-27', name: 'ثاني أيام عيد الفطر المبارك' },
  { dateIso: '2028-02-28', name: 'ثالث أيام عيد الفطر المبارك' },
  { dateIso: '2028-05-04', name: 'وقفة عرفات' },
  { dateIso: '2028-05-05', name: 'أول أيام عيد الأضحى المبارك' },
  { dateIso: '2028-05-06', name: 'ثاني أيام عيد الأضحى المبارك' },
  { dateIso: '2028-05-07', name: 'ثالث أيام عيد الأضحى المبارك' },
  { dateIso: '2028-05-08', name: 'رابع أيام عيد الأضحى المبارك' },
  { dateIso: '2028-05-25', name: 'رأس السنة الهجرية' },
  { dateIso: '2028-08-03', name: 'المولد النبوي الشريف' },
];

const EGYPT_ONLY_MOVABLE: OfficialHoliday[] = [
  { dateIso: '2025-04-21', name: 'شم النسيم' },
  { dateIso: '2026-04-13', name: 'شم النسيم' },
  { dateIso: '2027-05-03', name: 'شم النسيم' },
  { dateIso: '2028-04-17', name: 'شم النسيم' },
];

const KUWAIT_ONLY_MOVABLE: OfficialHoliday[] = [
  { dateIso: '2025-01-27', name: 'الإسراء والمعراج' },
  { dateIso: '2026-01-16', name: 'الإسراء والمعراج' },
  { dateIso: '2027-01-05', name: 'الإسراء والمعراج' },
  { dateIso: '2028-12-14', name: 'الإسراء والمعراج' },
];

function buildRegionHolidaysForYears(
  region: HolidayRegion,
  years: number[]
): OfficialHoliday[] {
  if (region === 'custom') return [];

  const list: OfficialHoliday[] = [];
  const fixedRules = FIXED_HOLIDAYS_BY_REGION[region];
  for (const year of years) {
    for (const rule of fixedRules) {
      list.push({ dateIso: `${year}-${rule.mmdd}`, name: rule.name });
    }
  }

  const yearSet = new Set(years.map(String));
  for (const h of MOVABLE_HOLIDAYS_COMMON) {
    if (!yearSet.has(h.dateIso.slice(0, 4))) continue;
    // Saudi Arabia officially observes Eid al-Fitr & Eid al-Adha (not Hijri New Year / Mawlid)
    if (
      region === 'sa' &&
      (h.name.includes('الهجرية') || h.name.includes('المولد'))
    ) {
      continue;
    }
    list.push(h);
  }

  if (region === 'eg') {
    for (const h of EGYPT_ONLY_MOVABLE) {
      if (yearSet.has(h.dateIso.slice(0, 4))) list.push(h);
    }
  } else if (region === 'kw') {
    for (const h of KUWAIT_ONLY_MOVABLE) {
      if (yearSet.has(h.dateIso.slice(0, 4))) list.push(h);
    }
  }

  return list;
}

export function getHolidaysMapForYears(
  region: HolidayRegion = 'eg',
  customHolidays: CustomHolidayItem[] = [],
  years: number[]
): Record<string, OfficialHoliday> {
  const map: Record<string, OfficialHoliday> = {};
  const builtIn = buildRegionHolidaysForYears(region, years);
  for (const h of builtIn) {
    map[h.dateIso] = h;
  }
  // Custom holidays override or extend built-in holidays
  for (const c of customHolidays) {
    if (!c.dateIso || !c.name.trim()) continue;
    map[c.dateIso] = {
      dateIso: c.dateIso,
      name: c.name.trim(),
      isCustom: true,
      id: c.id,
    };
  }
  return map;
}

export function getHolidayForDate(
  dateIso: string,
  region: HolidayRegion = 'eg',
  customHolidays: CustomHolidayItem[] = []
): OfficialHoliday | null {
  if (!dateIso || dateIso.length < 10) return null;
  const year = Number(dateIso.slice(0, 4));
  if (!Number.isFinite(year)) return null;
  const map = getHolidaysMapForYears(region, customHolidays, [year]);
  return map[dateIso] ?? null;
}

export function getPeriodHolidays(
  periodDates: string[],
  region: HolidayRegion = 'eg',
  customHolidays: CustomHolidayItem[] = []
): OfficialHoliday[] {
  if (periodDates.length === 0) return [];
  const years = Array.from(
    new Set(periodDates.map((d) => Number(d.slice(0, 4))).filter((y) => Number.isFinite(y)))
  );
  const map = getHolidaysMapForYears(region, customHolidays, years);
  const result: OfficialHoliday[] = [];
  for (const d of periodDates) {
    const h = map[d];
    if (h) result.push(h);
  }
  return result;
}

function diffCalendarDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const a = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const b = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.round((b - a) / 86400000);
}

export function getUpcomingHolidays(
  todayIso: string,
  region: HolidayRegion = 'eg',
  customHolidays: CustomHolidayItem[] = [],
  limit = 4
): UpcomingHoliday[] {
  const year = Number(todayIso.slice(0, 4)) || new Date().getFullYear();
  const map = getHolidaysMapForYears(region, customHolidays, [year, year + 1]);
  return Object.values(map)
    .filter((h) => h.dateIso >= todayIso)
    .sort((a, b) => a.dateIso.localeCompare(b.dateIso))
    .slice(0, limit)
    .map((h) => ({
      ...h,
      daysUntil: Math.max(0, diffCalendarDays(todayIso, h.dateIso)),
    }));
}
