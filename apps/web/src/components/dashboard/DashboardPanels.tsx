import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@mui/material';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import EditRoundedIcon from '@mui/icons-material/EditRounded';
import DescriptionRoundedIcon from '@mui/icons-material/DescriptionRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';

import { getAuditLogs, type AuditLogEntry } from '../../api/auditLogs';
import { useSiteContent } from '../../api/site';
import { actionLabel, subjectOf } from '../../pages/supervisor/auditLabels';
import type { Tone } from '../../theme/theme';
import { ActivityRow, AnnouncementRow, Panel, PanelEmpty } from './DashboardKit';

const timeFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true });
const dayFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { weekday: 'long' });
const dateFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });

// «اليوم – 10:30 ص»، «أمس – 04:15 م»، اسم اليوم خلال أسبوع، وإلا التاريخ.
function activityTime(value: string) {
  const date = new Date(value);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday.getTime() - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  const time = timeFmt.format(date);
  if (days <= 0) return `اليوم – ${time}`;
  if (days === 1) return `أمس – ${time}`;
  if (days < 7) return `${dayFmt.format(date)} – ${time}`;
  return dateFmt.format(date).replaceAll('-', '/');
}

function activityLook(action: string): { tone: Tone; icon: ReactNode } {
  if (/REJECT|REVOK|CANCEL|DELET|DROP/.test(action)) return { tone: 'gold', icon: <CloseRoundedIcon /> };
  if (/APPROV|CONFIRM|CREATED|ISSUED|IMPORTED|ADD/.test(action)) return { tone: 'green', icon: <CheckRoundedIcon /> };
  if (/UPDATED|CHANGED|SET|ASSIGN/.test(action)) return { tone: 'blue', icon: <EditRoundedIcon /> };
  return { tone: 'gold', icon: <DescriptionRoundedIcon /> };
}

// آخر العمليات من سجل العمليات (لمن يملك صلاحية السجل: المسجّل، مدير النظام، الشؤون العلمية).
export function RecentActivityPanel({ limit = 4 }: { limit?: number }) {
  const navigate = useNavigate();
  const [items, setItems] = useState<AuditLogEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    getAuditLogs(1).then((page) => { if (active) setItems(page.items.slice(0, limit)); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [limit]);
  return (
    <Panel title="نشاطات حديثة" icon={<HistoryRoundedIcon />} action={{ to: '/audit-logs' }}>
      {failed ? <PanelEmpty text="تعذر تحميل النشاطات." />
        : !items ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} />)
          : !items.length ? <PanelEmpty text="لا توجد نشاطات بعد." />
            : items.map((entry) => {
              const look = activityLook(entry.action);
              const subject = subjectOf(entry.details);
              return <ActivityRow key={entry.id} {...look} title={`${actionLabel(entry.action)}${subject ? `: ${subject}` : ''}`} time={activityTime(entry.createdAt)} onClick={() => navigate('/audit-logs')} />;
            })}
    </Panel>
  );
}

const ANNOUNCEMENT_TONES: Tone[] = ['blue', 'gold', 'blue', 'green'];

// الإعلانات المنشورة على موقع الجامعة (لوحة الموقع ← الأخبار والإعلانات). تُفتح بصفحة الموقع العامة.
export function AnnouncementsPanel({ limit = 3 }: { limit?: number }) {
  const { content, failed, loading } = useSiteContent();
  const items = (content?.latestAnnouncements ?? []).slice(0, limit);
  return (
    <Panel title="الإعلانات والتنبيهات" icon={<CampaignRoundedIcon />} variant="navy" action={{ to: '/news', external: true }}>
      {failed ? <PanelEmpty text="تعذر تحميل الإعلانات." />
        : loading ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} height={40} />)
          : !items.length ? <PanelEmpty text="لا توجد إعلانات منشورة حاليًا." />
            : items.map((item, index) => (
              <AnnouncementRow
                key={item.id}
                title={item.title}
                tone={ANNOUNCEMENT_TONES[index % ANNOUNCEMENT_TONES.length]}
                date={item.publishedAt ? dateFmt.format(new Date(item.publishedAt)).replaceAll('-', '/') : '—'}
                onClick={() => window.open(`/news/${item.id}`, '_blank', 'noopener')}
              />
            ))}
    </Panel>
  );
}
