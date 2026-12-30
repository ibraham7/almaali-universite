import { tc } from '../../i18n';
import { tr } from './i18n';
import { Autocomplete, Box, Button, TextField } from '@mui/material';
import type { Line } from './storesApi';

// بنود مذكرة أو طلب: مادة وكمية.
export default function LinesEditor({ items, lines, onChange, qtyLabel = tr('quantity'), hint }: { items: Array<{ id: string; nameAr: string; unit: string }>; lines: Line[]; onChange: (l: Line[]) => void; qtyLabel?: string; hint?: (id: string) => string | undefined }) {
  const set = (i: number, p: Partial<Line>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...p } : l)));
  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      {lines.map((l, i) => {
        const it = items.find((x) => x.id === l.itemId) ?? null;
        return (
          <Box key={i} sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'minmax(0, 1fr) 120px auto', alignItems: 'start' }}>
            <Autocomplete size="small" popupIcon={null} sx={{ '& .MuiOutlinedInput-root .MuiAutocomplete-endAdornment': { insetInlineStart: 'auto', insetInlineEnd: 8 } }} options={items.filter((x) => x.id === l.itemId || !lines.some((y) => y.itemId === x.id))} value={it} getOptionLabel={(o) => o.nameAr} isOptionEqualToValue={(a, b) => a.id === b.id} onChange={(_, v) => set(i, { itemId: v?.id ?? '' })} noOptionsText={tr('noResults')} renderInput={(p) => <TextField {...p} label={tr('item')} helperText={it && hint?.(it.id)} />} />
            <TextField size="small" type="number" label={it ? `${qtyLabel} (${it.unit})` : qtyLabel} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} slotProps={{ htmlInput: { min: 0, step: 'any' } }} />
            <Button size="small" color="error" disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, j) => j !== i))}>{tc('delete')}</Button>
          </Box>
        );
      })}
      <Box><Button size="small" onClick={() => onChange([...lines, { itemId: '', qty: '' }])}>{tr('addAnotherItem')}</Button></Box>
    </Box>
  );
}
