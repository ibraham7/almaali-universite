import { useState } from 'react';
import { Button } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { allRows, useApi } from '../../api/useApi';
import { showDay } from '../central/centralPeriod';
import { query } from '../hr-admin/hrApi';
import { Bar, Block, Busy, Export, FormDialog, Grid, Note, Pager, Pick, Search, Tag } from '../hr-admin/HrKit';
import { DocDialog, UploadButton } from './QualityParts';
import { DOC_CATEGORY, DOC_STATE, pairs, unitPairs, uploadDoc, type DocRow, type Options, type PagedRows } from './qualityApi';

export default function DocumentsTab({ o, status }: { o: Options; status: string }) {
  const [f, setF] = useState({ q: '', unit: '', status, category: '', page: 1 }); const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, page: 1, ...p })); const { data, err, reload } = useApi<PagedRows<DocRow>>(`/quality/documents${query(f)}`); const [open, setOpen] = useState<string | null>(null); const [file, setFile] = useState<File | null>(null);
  const write = ['quality.review.update', 'quality.evaluations.manage', 'quality.standards.manage', 'quality.improvement.manage'].some((k) => o.keys.includes(k));
  return (
    <Block title="الأدلة والوثائق" action={<>{write && <UploadButton label="رفع وثيقة" onFile={async (x) => setFile(x)} />}<Export title="الأدلة والوثائق" heads={['الرقم', 'العنوان', 'التصنيف', 'الوحدة', 'الإصدار', 'الحالة', 'رفعها', 'التاريخ']} rows={async () => (await allRows<DocRow>((page) => `/quality/documents${query({ ...f, page })}`)).map((d) => [d.number, d.title, DOC_CATEGORY[d.category] ?? '', d.unit ?? '', d.version, DOC_STATE[d.status][0], d.by ?? '', d.on ? showDay(d.on) : ''])} /></>}>
      <Bar><Search label="بحث بالعنوان أو الرقم" onChange={(q) => { if (q !== f.q) set({ q }); }} /><Pick label="الوحدة" value={f.unit} onChange={(unit) => set({ unit })} options={unitPairs(o, true)} /><Pick label="التصنيف" value={f.category} onChange={(category) => set({ category })} options={pairs(DOC_CATEGORY)} /><Pick label="الحالة" value={f.status} onChange={(s) => set({ status: s })} options={pairs(DOC_STATE)} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={['الوثيقة', 'التصنيف', 'الوحدة', 'الإصدار', 'الحالة', '']} count={data.rows.length} empty="لا توجد وثائق.">{data.rows.map((d) => <tr key={d.id}><td><b>{d.title}</b><Note>{d.number}{d.requirement ? ` — دليل المتطلب ${d.requirement}` : ''} — {d.by ?? 'موظف'}، {showDay(d.on)}</Note></td><td>{DOC_CATEGORY[d.category]}</td><td>{d.unit ?? 'المكتب'}</td><td>{d.version}</td><td><Tag of={d.status} map={DOC_STATE} /></td><td><Button size="small" onClick={() => setOpen(d.id)}>فتح</Button></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((x) => ({ ...x, page }))} /></>}
      {open && <DocDialog id={open} onClose={() => setOpen(null)} onChanged={reload} />}
      {file && <FormDialog title="رفع وثيقة" note={`الملف: ${file.name}`} fields={[{ key: 'title', label: 'العنوان', full: true }, { key: 'category', label: 'التصنيف', type: 'select', options: pairs(DOC_CATEGORY), none: null }, { key: 'unitId', label: 'الوحدة', type: 'select', options: unitPairs(o), none: 'مكتب الجودة' }]} initial={{ title: file.name.replace(/\.[^.]*$/, ''), category: 'POLICY' }} saveLabel="رفع" onClose={() => setFile(null)} onSave={async (v) => { await uploadDoc('/quality/documents', file, v as Record<string, string>); reload(); }} />}
    </Block>
  );
}
