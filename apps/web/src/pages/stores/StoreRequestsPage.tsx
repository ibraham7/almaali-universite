import { tc } from '../../i18n';
import { tr } from './i18n';
import { useState } from 'react';
import { Box, Button, TextField } from '@mui/material';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import Alert from '../../components/FeedbackAlert';
import { PageHead } from '../../components/PageHead';
import { call, useApi } from '../../api/useApi';
import { Block, Busy, Grid, Note, Tag } from '../hr-admin/HrKit';
import { useFeedback } from '../hr-admin/useFeedback';
import LinesEditor from './LinesEditor';
import { linesText, REQUEST, toLines, type Line, type StoreRequest } from './storesApi';

// طلب مواد من المستودع: لكل موظف.
export default function StoreRequestsPage() {
  const fb = useFeedback(); const items = useApi<Array<{ id: string; nameAr: string; unit: string }>>('/stores/mine/catalog'); const { data, err, reload } = useApi<StoreRequest[]>('/stores/mine/requests');
  const [purpose, setPurpose] = useState(''); const [lines, setLines] = useState<Line[]>([{ itemId: '', qty: '' }]); const [busy, setBusy] = useState(false);
  const send = async () => { setBusy(true); if (await fb.run(() => call('post', '/stores/mine/requests', { purpose, lines: toLines(lines) }), tr('theRequestWasSentAndYou'))) { setPurpose(''); setLines([{ itemId: '', qty: '' }]); reload(); } setBusy(false); };
  return (
    <Box>
      <PageHead icon={<Inventory2RoundedIcon />} title={tr('supplyRequest')} note={tr('requestStationeryOrSuppliesFromThe')} />
      <Box sx={{ display: 'grid', gap: 2 }}>
        {fb.node}
        <Block title={tr('newRequest')}>{items.data && !items.data.length ? <Alert inline severity="info">{tr('noItemsAreSetUpIn')}</Alert> : <><LinesEditor items={items.data ?? []} lines={lines} onChange={setLines} /><TextField size="small" label={tr('purpose')} value={purpose} onChange={(e) => setPurpose(e.target.value)} multiline minRows={2} /><Box><Button variant="contained" disabled={busy} onClick={() => void send()}>{tr('sendTheRequest')}</Button></Box></>}</Block>
        <Block title={tr('myRequests')}>{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
          {data && <Grid heads={[tr('number'), tr('items'), tr('purpose'), tr('status'), '']} count={data.length} empty={tr('thereAreNoRequests')}>{data.map((r) => <tr key={r.id}><td><b>{r.number}</b><Note>{r.on}</Note></td><td>{linesText(r.lines)}</td><td>{r.purpose}</td><td><Tag of={r.status} map={REQUEST} />{r.reply && <Note>{r.reply}</Note>}</td><td>{r.status === 'PENDING' && <Button size="small" color="error" onClick={() => void fb.run(() => call('delete', `/stores/mine/requests/${r.id}`), tr('theRequestWasCancelled')).then(reload)}>{tc('cancel')}</Button>}</td></tr>)}</Grid>}
        </Block>
      </Box>
    </Box>
  );
}
