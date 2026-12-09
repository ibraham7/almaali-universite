// مستويات تنبيه المهل. منطق نقي بلا قاعدة بيانات ليسهل اختباره وضبطه.

export type EscalationLevel = 'WARN' | 'URGENT' | 'DUE' | 'OVERDUE' | 'SEVERE';

export interface EscalationConfig {
  // نسبة المهلة المنقضية (من الفتح إلى الموعد) التي يُرسل عندها «تنبيه» ثم «عاجل»
  warnPercent: number;
  urgentPercent: number;
  // أيام بعد الموعد لـ«متأخر» و«متأخر جدًا»
  overdueAfterDays: number;
  severeAfterDays: number;
}

export const DEFAULT_ESCALATION: EscalationConfig = { warnPercent: 50, urgentPercent: 80, overdueAfterDays: 1, severeAfterDays: 3 };

// مفتاح الضبط في جدول AffairsSetting (قيمة JSON). أي حقل ناقص أو غير صالح يرجع للافتراضي.
export const ESCALATION_SETTING_KEY = 'deadlineEscalation';

const DAY_MS = 86_400_000;

export function resolveConfig(raw: unknown): EscalationConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pick = (key: keyof EscalationConfig, min: number, max: number) => {
    const v = Number(r[key]);
    return Number.isFinite(v) && v >= min && v <= max ? v : DEFAULT_ESCALATION[key];
  };
  const cfg: EscalationConfig = {
    warnPercent: pick('warnPercent', 1, 98), urgentPercent: pick('urgentPercent', 2, 99),
    overdueAfterDays: pick('overdueAfterDays', 0.01, 365), severeAfterDays: pick('severeAfterDays', 0.01, 365),
  };
  // ترتيب غير منطقي يرجع كله للافتراضي بدل نتائج غريبة
  if (cfg.warnPercent >= cfg.urgentPercent || cfg.overdueAfterDays >= cfg.severeAfterDays) return { ...DEFAULT_ESCALATION };
  return cfg;
}

// أعلى مستوى وصلته المهلة الآن، أو null إن لم يبلغ أول مستوى. لا نرسل المستويات الفائتة بأثر رجعي.
export function levelFor(start: Date, due: Date, now: Date, cfg: EscalationConfig = DEFAULT_ESCALATION): EscalationLevel | null {
  const t = now.getTime();
  const d = due.getTime();
  if (t >= d + cfg.severeAfterDays * DAY_MS) return 'SEVERE';
  if (t >= d + cfg.overdueAfterDays * DAY_MS) return 'OVERDUE';
  if (t >= d) return 'DUE';
  const span = d - start.getTime();
  if (span <= 0) return null;
  const pct = ((t - start.getTime()) / span) * 100;
  if (pct >= cfg.urgentPercent) return 'URGENT';
  if (pct >= cfg.warnPercent) return 'WARN';
  return null;
}

export const LEVEL_TITLE: Record<EscalationLevel, string> = {
  WARN: 'تنبيه: اقتربت مهلة',
  URGENT: 'عاجل: مهلة على وشك الانتهاء',
  DUE: 'حان موعد',
  OVERDUE: 'متأخر: انقضت مهلة',
  SEVERE: 'متأخر جدًا: تصعيد مهلة',
};

export const dedupeKeyFor = (entity: 'REQ' | 'REF', id: string, level: EscalationLevel) => `ESC:${entity}:${id}:${level}`;
