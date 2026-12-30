import { tr } from './i18n';
import { MenuItem, Stack, TextField } from '@mui/material';
import type { ServiceFormField } from '../../api/affairs';

// خانات نموذج الخدمة كما يعبّئها الطالب، أو الموظف بالنيابة عنه.
export default function ServiceFormFields({ fields, values, onChange, disabled }: { fields: ServiceFormField[]; values: Record<string, string>; onChange?: (values: Record<string, string>) => void; disabled?: boolean }) {
  return (
    <Stack spacing={2}>
      {fields.map((f) => (
        <TextField
          key={f.id} label={f.label} required={f.required} disabled={disabled} value={values[f.id] ?? ''} onChange={(e) => onChange?.({ ...values, [f.id]: e.target.value })}
          select={f.type === 'choice'} multiline={f.type === 'long'} minRows={f.type === 'long' ? 3 : undefined} type={f.type === 'date' ? 'date' : 'text'}
          slotProps={{ inputLabel: f.type === 'date' ? { shrink: true } : undefined, htmlInput: { maxLength: 1000, ...(f.type === 'number' ? { inputMode: 'decimal' } : {}) } }}
        >
          {f.type === 'choice' ? [...(f.required ? [] : [<MenuItem key="" value="">{tr('noSelection')}</MenuItem>]), ...f.options.map((o) => <MenuItem key={o} value={o}>{o}</MenuItem>)] : undefined}
        </TextField>
      ))}
    </Stack>
  );
}
