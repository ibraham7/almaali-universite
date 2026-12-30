import { tc } from '../../i18n';
import { tr } from './i18n';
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
      <DialogTitle sx={{ fontWeight: 800 }}>{tr('version2', { guideTitle: row.guideTitle, version: row.version })}</DialogTitle>
      <DialogContent dividers sx={{ display: 'grid', gap: 2.5 }}>{!data ? <Busy /> : <><Note>{data.snapshot.summary}</Note>{data.snapshot.topics.map((t, i) => <div key={t.id}><Typography component="h3" sx={{ fontWeight: 800, mb: 1 }}>{i + 1}. {t.title}</Typography><TopicView topic={t} /></div>)}</>}</DialogContent>
      <DialogActions><Button onClick={onClose}>{tc('close')}</Button></DialogActions>
    </Dialog>
  );
}

export function VersionsTable({ rows, canRestore, onRestored, showGuide }: { rows: VersionRow[]; canRestore: boolean; onRestored: () => void; showGuide?: boolean }) {
  const [view, setView] = useState<VersionRow | null>(null); const [back, setBack] = useState<VersionRow | null>(null);
  return (
    <>
      <Grid heads={[...(showGuide ? [tr('guide2')] : []), tr('version'), tr('publishDate'), tr('publishedBy'), tr('whatChanged'), '']} count={rows.length} empty={tr('thereAreNoVersions')}>
        {rows.map((v) => <tr key={v.id}>{showGuide && <td>{v.guideTitle}</td>}<td>{v.version} {v.current && <Chip size="small" color="success" label={tr('current')} />}</td><td>{when(v.createdAt)}</td><td>{v.publishedByName ?? tr('system')}</td><td>{v.note || '—'}</td><td><Button size="small" onClick={() => setView(v)}>{tc('view')}</Button>{canRestore && !v.current && <Button size="small" onClick={() => setBack(v)}>{tr('restore')}</Button>}</td></tr>)}
      </Grid>
      {view && <VersionView row={view} onClose={() => setView(null)} />}
      {back && <FormDialog title={tr('restoreVersion', { version: back.version })} note={tr('thisVersionsContentReplacesTheCurrent', { guideTitle: back.guideTitle })} fields={[]} initial={{}} saveLabel={tr('restore')} onClose={() => setBack(null)} onSave={async () => { await call('post', `/help-center/versions/${back.id}/restore`); onRestored(); }} />}
    </>
  );
}
