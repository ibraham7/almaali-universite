import { useCallback, useEffect, useState } from 'react';
import { Box, Button, Card, Chip, MenuItem, TextField } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';
import { ADJ_STATUS, ADJ_TYPES, financeFileApi, type AdjustmentRow } from '../../api/finance';

export default function AdjustmentsTab() {
  const [status, setStatus] = useState('PENDING');
  const [rows, setRows] = useState<AdjustmentRow[]>([]);
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const reload = useCallback(() => { financeFileApi.adjustments(status || undefined).then(setRows).catch((e) => setErr(accessError(e))); }, [status]);
  useEffect(() => { reload(); }, [reload]);
  const decide = async (r: AdjustmentRow, approve: boolean) => {
    const note = approve ? '' : window.prompt('سبب الرفض؟') ?? '';
    if (!approve && !note) return;
    try { await financeFileApi.decideAdjustment(r.id, approve, note); setOk(approve ? 'اعتُمد وطُبّق على الحساب.' : 'رُفض الطلب.'); reload(); } catch (e) { setErr(accessError(e)); }
  };
  return (
    <Box sx={{ display: 'grid', gap: 2 }}>
      {err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}
      {ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}
      <Alert severity="info">يسجّل موظف المالية الطلب بعد القرار الرسمي، ولا يُطبَّق إلا باعتماد صاحب صلاحية الاعتماد (شخص آخر).</Alert>
      <TextField select size="small" label="الحالة" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ maxWidth: 220 }}>
        <MenuItem value="">الكل</MenuItem>{Object.entries(ADJ_STATUS).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
      </TextField>
      <Card>
        <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', '& td, & th': { p: 1, textAlign: 'right', borderBottom: '1px solid', borderColor: 'divider' } }}>
          <thead><tr><th>الطالب</th><th>الفصل</th><th>النوع</th><th>المبلغ</th><th>السبب والجهة</th><th>سجّله</th><th>الحالة</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{r.studentName}<br /><small>{r.universityId}</small></td><td>{r.semester}</td><td>{ADJ_TYPES[r.type]}</td><td><b>{r.amount}</b>{r.percent ? ` (${r.percent}%)` : ''}</td>
                <td>{r.reason}<br /><small>{r.approvedByBody}{r.approvalRef ? ` — ${r.approvalRef}` : ''} — {r.approvedAt}</small></td><td>{r.requestedBy}</td>
                <td><Chip size="small" color={r.status === 'APPLIED' ? 'success' : r.status === 'PENDING' ? 'warning' : 'default'} label={ADJ_STATUS[r.status]} />{r.decidedBy ? <><br /><small>{r.decidedBy}</small></> : null}</td>
                <td>{r.status === 'PENDING' && <><Button size="small" color="success" onClick={() => decide(r, true)}>اعتماد</Button><Button size="small" color="error" onClick={() => decide(r, false)}>رفض</Button></>}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8}>لا طلبات.</td></tr>}
          </tbody>
        </Box>
      </Card>
    </Box>
  );
}
