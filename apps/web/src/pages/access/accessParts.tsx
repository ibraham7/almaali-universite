import { tTerm } from '../../i18n';
import { tr } from './i18n';
import { useEffect, useState } from 'react';
import { Autocomplete, MenuItem, Stack, TextField } from '@mui/material';
import { accessApi, SCOPE_LABELS, type ScopeOptions, type ScopeType, type UserHit } from '../../api/access';


// اختيار مستخدم بالبحث (موظفون فقط).
export function UserPicker({ value, onChange, label = tr('user'), search = accessApi.users }: { value: UserHit | null; onChange: (user: UserHit | null) => void; label?: string; search?: (q?: string) => Promise<UserHit[]> }) {
  const [options, setOptions] = useState<UserHit[]>([]);
  const [text, setText] = useState('');
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => { search(text).then((rows) => { if (alive) setOptions(rows); }).catch(() => undefined); }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [text, search]);
  return (
    <Autocomplete size="small" options={options} value={value} onChange={(_, v) => onChange(v)} inputValue={text} onInputChange={(_, v) => setText(v)} filterOptions={(x) => x} noOptionsText={tr('noResults')} isOptionEqualToValue={(a, b) => a.id === b.id}
      getOptionLabel={(u) => `${u.displayName ?? u.username ?? u.email} (${u.username ?? u.email})`} renderInput={(params) => <TextField {...params} label={label} />} />
  );
}

export interface ScopeValue { scopeType: ScopeType; scopeId: string }
// اختيار نطاق الإسناد: الجامعة أو كلية/قسم/برنامج محدد.
export function ScopePicker({ value, onChange }: { value: ScopeValue; onChange: (v: ScopeValue) => void }) {
  const [options, setOptions] = useState<ScopeOptions | null>(null);
  useEffect(() => { let alive = true; accessApi.scopes().then((s) => { if (alive) setOptions(s); }).catch(() => undefined); return () => { alive = false; }; }, []);
  const list = value.scopeType === 'UNIVERSITY' ? [] : options?.[value.scopeType] ?? [];
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
      <TextField size="small" select label={tr('scope2')} value={value.scopeType} onChange={(e) => onChange({ scopeType: e.target.value as ScopeType, scopeId: '' })} sx={{ minWidth: 130 }} fullWidth>
        {(Object.keys(SCOPE_LABELS) as ScopeType[]).map((t) => <MenuItem key={t} value={t}>{SCOPE_LABELS[t]}</MenuItem>)}
      </TextField>
      {value.scopeType !== 'UNIVERSITY' && (
        <TextField size="small" select label={SCOPE_LABELS[value.scopeType]} value={value.scopeId} onChange={(e) => onChange({ ...value, scopeId: e.target.value })} fullWidth>
          {list.map((o) => <MenuItem key={o.id} value={o.id}>{tTerm(o.nameAr)}</MenuItem>)}
        </TextField>
      )}
    </Stack>
  );
}
