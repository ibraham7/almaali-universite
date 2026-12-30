import { tr } from './i18n';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Box, Button, Card, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import { useApi } from '../../api/useApi';
import { query } from '../hr-admin/hrApi';
import { Block, Busy, Note, Pager } from '../hr-admin/HrKit';
import { Availability, CatalogSearch, Cover, ItemDialog } from './LibraryKit';
import { describe, NO_FILTERS, type Filters, type ItemPage, type Options } from './libraryApi';

// الفهرس كما يستعمله موظف المكتبة: بحث وتفاصيل المادة ومكان كل نسخة وعند من هي.
export default function SearchTab() {
  const [params] = useSearchParams(); const [f, setF] = useState<Filters>({ ...NO_FILTERS, digital: params.get('digital') ?? '' }); const options = useApi<Options>('/library/catalog/options'); const { data, err } = useApi<ItemPage>(`/library/items${query({ ...f, status: 'ACTIVE' })}`); const [open, setOpen] = useState<string | null>(null);
  return (
    <Block>
      <CatalogSearch f={f} onChange={setF} options={options.data} />{err && <Alert inline severity="error">{err}</Alert>}{!data && !err && <Busy />}
      {data && <>{!data.rows.length && <Note>{tr('thereAreNoResults')}</Note>}<Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))', xl: 'repeat(3, minmax(0, 1fr))' } }}>
        {data.rows.map((i) => <Card key={i.id} variant="outlined" sx={{ p: 1.5, display: 'flex', gap: 1.5 }}><Cover id={i.cover} title={i.title} width={52} /><Box sx={{ flex: 1, minWidth: 0, display: 'grid', gap: 0.5, alignContent: 'start' }}><Typography component="h2" sx={{ fontWeight: 800, fontSize: 14.5 }}>{i.title}</Typography><Note>{describe(i)}</Note><Note>{[i.category, i.callNumber, i.location].filter(Boolean).join(' — ')}</Note><Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}><Availability i={i} /><Button size="small" onClick={() => setOpen(i.id)}>{tr('details')}</Button></Box></Box></Card>)}
      </Box><Pager page={data.page} pages={data.pages} total={data.total} onChange={(page) => setF({ ...f, page })} /></>}
      {open && <ItemDialog id={open} base="/library/items" onClose={() => setOpen(null)} />}
    </Block>
  );
}
