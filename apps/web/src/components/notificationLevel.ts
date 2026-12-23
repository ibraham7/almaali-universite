import { TONES, type Tone } from '../theme/theme';

// مستويات تنبيه المهل. اللون والوسم يظهران في الجرس والتنبيه اللحظي والسجل.
export const NOTIFICATION_LEVELS: Record<string, { label: string; tone: Tone }> = {
  WARN: { label: 'تنبيه', tone: 'blue' },
  URGENT: { label: 'عاجل', tone: 'gold' },
  DUE: { label: 'حان الموعد', tone: 'red' },
  OVERDUE: { label: 'متأخر', tone: 'red' },
  SEVERE: { label: 'متأخر جدًا', tone: 'red' },
};

export const levelStyle = (level?: string | null) => {
  const info = level ? NOTIFICATION_LEVELS[level] : undefined;
  return info ? { ...info, colors: TONES[info.tone], strong: level === 'OVERDUE' || level === 'SEVERE' } : null;
};

// أنواع الإشعارات لفلتر السجل (تطابق مجموعات الخادم).
export const NOTIFICATION_GROUPS: { value: string; label: string }[] = [
  { value: '', label: 'الكل' },
  { value: 'requests', label: 'طلبات الشؤون' },
  { value: 'registration', label: 'التسجيل' },
  { value: 'messages', label: 'الرسائل' },
  { value: 'tickets', label: 'التذاكر' },
  { value: 'decisions', label: 'القرارات' },
  { value: 'hr', label: 'طلباتي وإجازاتي' },
  { value: 'deadlines', label: 'تنبيهات المهل' },
];

// وجهة الإشعار: طلب شؤون (حسب الدور)، أو صفحة الوحدة المرسلة (التسجيل، الرسائل، التذاكر، القرارات).
export function notificationTarget(role: string, item: { requestId?: string | null; link?: string | null }): string | null {
  if (item.requestId) {
    return role === 'STUDENT' ? `/student/requests?open=${item.requestId}` : role === 'ADVISOR' ? `/advisor/affairs?request=${item.requestId}` : `/affairs?tab=requests&open=${item.requestId}`;
  }
  return item.link && item.link.startsWith('/') ? item.link : null;
}
