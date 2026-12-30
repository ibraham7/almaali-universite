import { tc } from '../i18n';
import { TONES, type Tone } from '../theme/theme';

// مستويات تنبيه المهل. اللون والوسم يظهران في الجرس والتنبيه اللحظي والسجل.
export const NOTIFICATION_LEVELS: Record<string, { label: string; tone: Tone }> = {
  WARN: { label: tc('notice'), tone: 'blue' },
  URGENT: { label: tc('urgent'), tone: 'gold' },
  DUE: { label: tc('dueNow'), tone: 'red' },
  OVERDUE: { label: tc('overdue'), tone: 'red' },
  SEVERE: { label: tc('severelyOverdue'), tone: 'red' },
};

export const levelStyle = (level?: string | null) => {
  const info = level ? NOTIFICATION_LEVELS[level] : undefined;
  return info ? { ...info, colors: TONES[info.tone], strong: level === 'OVERDUE' || level === 'SEVERE' } : null;
};

// أنواع الإشعارات لفلتر السجل (تطابق مجموعات الخادم).
export const NOTIFICATION_GROUPS: { value: string; label: string }[] = [
  { value: '', label: tc('all') },
  { value: 'requests', label: tc('affairsRequests') },
  { value: 'registration', label: tc('registration') },
  { value: 'messages', label: tc('messages') },
  { value: 'tickets', label: tc('tickets') },
  { value: 'decisions', label: tc('decisions') },
  { value: 'hr', label: tc('myRequestsAndLeaves') },
  { value: 'deadlines', label: tc('deadlineAlerts') },
];

// وجهة الإشعار: طلب شؤون (حسب الدور)، أو صفحة الوحدة المرسلة (التسجيل، الرسائل، التذاكر، القرارات).
export function notificationTarget(role: string, item: { requestId?: string | null; link?: string | null }): string | null {
  if (item.requestId) {
    return role === 'STUDENT' ? `/student/requests?open=${item.requestId}` : role === 'ADVISOR' ? `/advisor/affairs?request=${item.requestId}` : `/affairs?tab=requests&open=${item.requestId}`;
  }
  return item.link && item.link.startsWith('/') ? item.link : null;
}
