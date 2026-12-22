import { useState } from 'react';
import { Box, Button, LinearProgress, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { Tile, Tiles } from '../../components/PageHead';
import { useApi } from '../../api/useApi';
import { Block, Busy, Export, Grid, Note } from '../hr-admin/HrKit';
import type { QSummary, Results } from './surveysApi';

function Summary({ list }: { list: QSummary[] }) {
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {list.map((q, i) => (
        <Box key={q.id}>
          <Typography sx={{ fontWeight: 700, fontSize: 14.5 }}>{i + 1}. {q.text}</Typography><Note>{q.average != null ? `المتوسط ${q.average} من 5 — ` : ''}{q.count} إجابة</Note>
          {q.bars?.map((b) => <Box key={b.label} sx={{ display: 'grid', gridTemplateColumns: 'minmax(40px, 160px) minmax(0, 1fr) 48px', gap: 1, alignItems: 'center', my: 0.5 }}><Typography sx={{ fontSize: 13 }}>{b.label}</Typography><LinearProgress variant="determinate" value={q.count ? (b.count / q.count) * 100 : 0} aria-label={`${b.label}: ${b.count}`} sx={{ height: 9, borderRadius: 5 }} /><Typography sx={{ fontSize: 13 }}>{b.count}</Typography></Box>)}
          {q.texts?.map((t, j) => <Typography key={j} sx={{ fontSize: 13.5, py: 0.5, borderBottom: '1px solid', borderColor: 'divider', whiteSpace: 'pre-line' }}>{t}</Typography>)}
        </Box>
      ))}
    </Box>
  );
}

export default function SurveyResults({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, err } = useApi<Results>(`/surveys/${id}/results`); const [sec, setSec] = useState<string | null>(null); const one = data?.sections.find((s) => s.id === sec);
  const few = data && <Alert inline severity="info">تظهر النتائج بعد {data.min} مشاركات على الأقل حفاظاً على سرّية المشاركين.</Alert>;
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      <Box><Button onClick={() => (one ? setSec(null) : onBack())}>رجوع</Button></Box>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && !one && <>
        <Typography variant="h5">{data.title}</Typography>
        <Tiles><Tile label="المشاركات" value={data.responses} />{data.invited !== null && <Tile label={data.kind === 'COURSE' ? 'التقييمات الممكنة' : 'المدعوون'} value={data.invited} />}{data.invited ? <Tile label="نسبة المشاركة" value={`${Math.round((data.responses / data.invited) * 1000) / 10}%`} /> : null}</Tiles>
        {data.sections.length > 0 && <Block title="حسب المقرر والمدرّس" action={<Export title={data.title} heads={['المقرر', 'الشعبة', 'المدرّس', 'المشاركات', 'المتوسط من 5']} rows={() => data.sections.map((s) => [s.course, s.section, s.teacher ?? '', s.responses, s.average ?? ''])} />}><Grid heads={['المقرر', 'الشعبة', 'المدرّس', 'المشاركات', 'المتوسط من 5', '']} count={data.sections.length}>{data.sections.map((s) => <tr key={s.id}><td><b>{s.course}</b></td><td>{s.section}</td><td>{s.teacher ?? '—'}</td><td>{s.responses}</td><td>{s.average ?? '—'}</td><td>{s.summary ? <Button size="small" onClick={() => setSec(s.id)}>التفاصيل</Button> : <Note>مشاركات قليلة</Note>}</td></tr>)}</Grid></Block>}
        <Block title="ملخّص الأسئلة">{data.summary ? <Summary list={data.summary} /> : few}</Block>
      </>}
      {one?.summary && <Block title={`${one.course} — ${one.teacher ?? 'بلا مدرّس'}`}><Summary list={one.summary} /></Block>}
    </Box>
  );
}
