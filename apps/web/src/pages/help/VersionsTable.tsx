import { useState } from 'react';
import { Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { call, useApi } from '../../api/useApi';
import { Busy, FormDialog, Grid, Note } from '../hr-admin/HrKit';
import { TopicView } from './GuideView';
import { when, type Topic, type VersionRow } from './helpApi';

function VersionView({ row, onClose }: { row: VersionRow; onClose: () => void }) {
  const { data } = useApi<{ snapshot: { title: string; summary: string; topics: Topic[] } }>(`/help-center/versions/${row.id}`);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ fontWeight: 800 }}>{row.guideTitle}، الإصدار {row.version}</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2.5 }}>{!data ? <Busy /> : <><Note>{data.snapshot.summary}</Note>{data.snapshot.topics.map((t, i) => <div key={t.id}><Typography component="h3" sx={{ fontWeight: 800, mb: 1 }}>{i + 1}. {t.title}</Typography><TopicView topic={t} /></div>)}</>}</DialogContent>
      <DialogActions><Button onClick={onClose}>إغلاق</Button></DialogActions>
    </Dialog>
  );
}

export function VersionsTable({ rows, canRestore, onRestored, showGuide }: { rows: VersionRow[]; canRestore: boolean; onRestored: () => void; showGuide?: boolean }) {
  const [view, setView] = useState<VersionRow | null>(null); const [back, setBack] = useState<VersionRow | null>(null);
  return (
    <>
      <Grid heads={[...(showGuide ? ['الدليل'] : []), 'الإصدار', 'تاريخ النشر', 'نشره', 'ما الذي تغيّر', '']} count={rows.length} empty="لا توجد إصدارات.">
        {rows.map((v) => <tr key={v.id}>{showGuide && <td>{v.guideTitle}</td>}<td>{v.version} {v.current && <Chip size="small" color="success" label="الحالي" />}</td><td>{when(v.createdAt)}</td><td>{v.publishedByName ?? 'النظام'}</td><td>{v.note || '—'}</td><td><Button size="small" onClick={() => setView(v)}>عرض</Button>{canRestore && !v.current && <Button size="small" onClick={() => setBack(v)}>استعادة</Button>}</td></tr>)}
      </Grid>
      {view && <VersionView row={view} onClose={() => setView(null)} />}
      {back && <FormDialog title={`استعادة الإصدار ${back.version}`} note={`يحل محتوى هذا الإصدار محل المسودة الحالية لدليل «${back.guideTitle}». لا يتغير ما يراه المستخدمون حتى تنشره.`} fields={[]} initial={{}} saveLabel="استعادة" onClose={() => setBack(null)} onSave={async () => { await call('post', `/help-center/versions/${back.id}/restore`); onRestored(); }} />}
    </>
  );
}
