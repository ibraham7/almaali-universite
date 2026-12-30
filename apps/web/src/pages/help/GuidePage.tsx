import { tr } from './i18n';
import { dir, start } from '../../i18n';
import { PreviousArrowIcon } from '../../components/directionIcons';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, ButtonBase, Chip, InputAdornment, TextField, Typography } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import RateReviewRoundedIcon from '@mui/icons-material/RateReviewRounded';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import Alert from '../../components/FeedbackAlert';
import { call, useApi } from '../../api/useApi';
import { WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { TONES, universityColors as C } from '../../theme/theme';
import { Bar, Block, Busy, FormDialog, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import { TopicView } from './GuideView';
import { REQUEST_STATUS, matches, when, type MyRequest, type ReadGuide } from './helpApi';
import { PanelIcon } from './PanelIcon';

function Guide({ guide, topicId, onBack, onAsk }: { guide: ReadGuide; topicId: string | null; onBack?: () => void; onAsk: () => void }) {
  const [open, setOpen] = useState<string | null>(topicId ?? guide.topics[0]?.id ?? null);
  return (
    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Bar>
        {onBack && <Button size="small" startIcon={<PreviousArrowIcon />} onClick={onBack}>{tr('allGuides')}</Button>}
        <Box sx={{ flex: 1 }} /><Button size="small" variant="outlined" startIcon={<RateReviewRoundedIcon />} onClick={onAsk}>{tr('requestAnUpdateOrClarification')}</Button>
      </Bar>
      <Block>
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center' }}>
          <PanelIcon panel={guide.panelKey} size={52} />
          <Box sx={{ minWidth: 0 }}><Typography component="h2" sx={{ fontSize: { xs: 17, md: 20 }, fontWeight: 800, color: C.navyDark }}>{guide.title}</Typography><Note>{guide.summary}</Note><Note>{tr('lastUpdatedVersion', { publishedAt: when(guide.publishedAt), version: guide.version })}</Note></Box>
        </Box>
      </Block>
      <Box>
        {guide.topics.map((t, i) => (
          <Accordion key={t.id} expanded={open === t.id} onChange={(_, on) => setOpen(on ? t.id : null)} disableGutters elevation={0} sx={{ border: `1px solid ${C.border}`, borderRadius: '12px !important', mb: 1, '&::before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMoreRoundedIcon />}><Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center' }}><Typography component="span" sx={{ color: C.goldDark, fontWeight: 800, fontSize: 14 }}>{i + 1}</Typography><Typography component="h3" sx={{ fontWeight: 700, fontSize: 15 }}>{t.title}</Typography></Box></AccordionSummary>
            <AccordionDetails sx={{ borderTop: `1px solid ${C.border}`, pt: 1.75 }}><TopicView topic={t} /></AccordionDetails>
          </Accordion>
        ))}
      </Box>
    </Box>
  );
}

// دليل الاستخدام: لكل مستخدم الأدلة التي تناسب دوره وصلاحياته فقط.
export default function GuidePage() {
  const [params, setParams] = useSearchParams(); const fb = useFeedback(); const [q, setQ] = useState(''); const [ask, setAsk] = useState<ReadGuide | null>(null);
  const { data, err } = useApi<{ guides: ReadGuide[] }>('/help/mine'); const asked = useApi<MyRequest[]>('/help/requests/mine');
  const guides = data?.guides ?? []; const current = guides.find((g) => g.id === params.get('id')); const showRequests = params.get('view') === 'requests';
  const hits = q.trim() ? guides.flatMap((g) => g.topics.filter((t) => matches(q, g.title, t.title, t.body)).map((t) => ({ g, t }))) : null;
  const go = (next: Record<string, string>) => { setQ(''); setParams(next); };
  return (
    <Box dir={dir}>
      <WelcomeBanner title={tr('userGuide')} description={tr('explanationsOfThePagesAndServices')} icon={<MenuBookRoundedIcon />}>
        <TextField size="small" fullWidth placeholder={tr('searchForATopicOrService')} value={q} onChange={(e) => setQ(e.target.value)} sx={{ bgcolor: '#FFFFFF', borderRadius: '10px' }} slotProps={{ htmlInput: { 'aria-label': tr('searchTheGuides') }, input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }} />
      </WelcomeBanner>
      {fb.node}{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {hits && (
        <Block title={tr('searchResults', { count: hits.length })}>
          {hits.map(({ g, t }) => <ButtonBase key={t.id} onClick={() => go({ id: g.id, topic: t.id })} sx={{ justifyContent: 'flex-start', textAlign: start, p: 1.25, borderRadius: '10px', border: `1px solid ${C.border}`, fontFamily: 'inherit', '&:hover': { bgcolor: '#F6F8FB' } }}><Box><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{t.title}</Typography><Note>{g.title}</Note></Box></ButtonBase>)}
          {!hits.length && <Note>{tr('noResultsTryAnotherWord')}</Note>}
        </Block>
      )}
      {!hits && current && <Guide key={`${current.id}-${params.get('topic')}`} guide={current} topicId={params.get('topic')} onBack={() => go({})} onAsk={() => setAsk(current)} />}
      {!hits && !current && data && !showRequests && (
        <Box sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' } }}>
          {guides.map((g) => (
            <ButtonBase key={g.id} onClick={() => go({ id: g.id })} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.75, p: 2.25, textAlign: start, fontFamily: 'inherit', bgcolor: '#FFFFFF', borderRadius: '16px', border: `1px solid ${C.border}`, boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', '&:hover': { borderColor: TONES.blue.line, boxShadow: '0 8px 24px rgba(5, 39, 70, 0.1)' } }}>
              <PanelIcon panel={g.panelKey} size={52} />
              <Box sx={{ flex: 1, minWidth: 0 }}><Typography component="h2" sx={{ fontWeight: 800, fontSize: 15.5, color: C.navyDark }}>{g.title}</Typography><Note>{g.summary}</Note><Chip size="small" label={tr('topics', { topics: g.topics.length })} sx={{ mt: 1, bgcolor: C.softBlue, color: C.navy, fontWeight: 700 }} /></Box>
            </ButtonBase>
          ))}
          {!guides.length && <Note>{tr('thereAreNoPublishedGuidesFor')}</Note>}
        </Box>
      )}
      {!hits && !current && Boolean(asked.data?.length) && (
        <Box sx={{ mt: 2 }}>
          <Block title={tr('myGuideUpdateRequests')}>
            {asked.data!.map((r) => <Box key={r.id} sx={{ p: 1.5, borderRadius: '10px', border: `1px solid ${C.border}` }}><Bar><Typography sx={{ fontWeight: 700, fontSize: 14, flex: 1 }}>{r.guide?.title ?? tr('userGuide')}</Typography><Tag of={r.status} map={REQUEST_STATUS} /><Note>{when(r.createdAt)}</Note></Bar><Typography sx={{ fontSize: 13.5, mt: 0.5, overflowWrap: 'anywhere' }}>{r.text}</Typography>{r.reply && <Typography sx={{ fontSize: 13.5, mt: 0.75, color: C.navy, overflowWrap: 'anywhere' }}>{tr('reply', { reply: r.reply })}</Typography>}</Box>)}
          </Block>
        </Box>
      )}
      {ask && <FormDialog title={tr('updateRequest', { title: ask.title })} note={tr('writeWhatTheGuideIsMissing')} fields={[{ key: 'text', label: tr('requestText'), type: 'area' }]} initial={{ text: '' }} saveLabel={tr('send')} onClose={() => setAsk(null)} onSave={async (v) => { await call('post', '/help/requests', { guideId: ask.id, ...v }); fb.setOk(tr('yourRequestWasSentToThe')); asked.reload(); }} />}
    </Box>
  );
}
