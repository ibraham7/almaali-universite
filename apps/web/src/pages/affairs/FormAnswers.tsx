import { tr } from './i18n';
import { Box, Typography } from '@mui/material';
import type { FormAnswer } from '../../api/affairs';

export default function FormAnswers({ items }: { items: FormAnswer[] }) {
  if (!items.length) return null;
  return (
    <Box>
      <Typography sx={{ fontWeight: 700, mb: 1 }}>{tr('formData')}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25 }}>
        {items.map((a, i) => <Box key={i} sx={{ minWidth: 0 }}><Typography variant="caption" color="text.secondary">{a.label}</Typography><Typography variant="body2" sx={{ fontWeight: 600, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.value}</Typography></Box>)}
      </Box>
    </Box>
  );
}
