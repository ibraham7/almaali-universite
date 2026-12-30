import { tTerm } from '../../i18n';
import { tr } from './i18n';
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
    <Block title={tr('evidenceAndDocuments')} action={<>{write && <UploadButton label={tr('uploadADocument')} onFile={async (x) => setFile(x)} />}<Export title={tr('evidenceAndDocuments')} heads={[tr('number'), tr('title'), tr('classification'), tr('unit'), tr('version'), tr('status'), tr('uploadedBy'), tr('date')]} rows={async () => (await allRows<DocRow>((page) => `/quality/documents${query({ ...f, page })}`)).map((d) => [d.number, d.title, DOC_CATEGORY[d.category] ?? '', d.unit ?? '', d.version, DOC_STATE[d.status][0], d.by ?? '', d.on ? showDay(d.on) : ''])} /></>}>
      <Bar><Search label={tr('searchByTitleOrNumber')} onChange={(q) => { if (q !== f.q) set({ q }); }} /><Pick label={tr('unit')} value={f.unit} onChange={(unit) => set({ unit })} options={unitPairs(o, true)} /><Pick label={tr('classification')} value={f.category} onChange={(category) => set({ category })} options={pairs(DOC_CATEGORY)} /><Pick label={tr('status')} value={f.status} onChange={(s) => set({ status: s })} options={pairs(DOC_STATE)} /></Bar>
      {err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <><Grid heads={[tr('document'), tr('classification'), tr('unit'), tr('version'), tr('status'), '']} count={data.rows.length} empty={tr('thereAreNoDocuments')}>{data.rows.map((d) => <tr key={d.id}><td><b>{d.title}</b><Note>{tr('text', { number: d.number, v1: d.requirement ? ` ${tr('evidenceForRequirement', { requirement: d.requirement })}` : '', v2: d.by ?? tr('employee'), on: showDay(d.on) })}</Note></td><td>{DOC_CATEGORY[d.category]}</td><td>{tTerm(d.unit) ?? tr('theOffice')}</td><td>{d.version}</td><td><Tag of={d.status} map={DOC_STATE} /></td><td><Button size="small" onClick={() => setOpen(d.id)}>{tr('open')}</Button></td></tr>)}</Grid><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF((x) => ({ ...x, page }))} /></>}
      {open && <DocDialog id={open} onClose={() => setOpen(null)} onChanged={reload} />}
      {file && <FormDialog title={tr('uploadADocument')} note={tr('file', { name: file.name })} fields={[{ key: 'title', label: tr('title'), full: true }, { key: 'category', label: tr('classification'), type: 'select', options: pairs(DOC_CATEGORY), none: null }, { key: 'unitId', label: tr('unit'), type: 'select', options: unitPairs(o), none: tr('qualityOffice') }]} initial={{ title: file.name.replace(/\.[^.]*$/, ''), category: 'POLICY' }} saveLabel={tr('upload')} onClose={() => setFile(null)} onSave={async (v) => { await uploadDoc('/quality/documents', file, v as Record<string, string>); reload(); }} />}
    </Block>
  );
}
