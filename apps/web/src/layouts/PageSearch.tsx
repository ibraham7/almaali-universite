import { tNav } from '../i18n';
import { Autocomplete, InputAdornment, TextField } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useNavigate } from 'react-router-dom';

// بحث سريع بين الصفحات المتاحة لمدير النظام الأعلى.
export default function PageSearch({ pages }: { pages: Array<{ label: string; path: string }> }) {
  const navigate = useNavigate();
  return (
    <Autocomplete
      size="small" options={pages} value={null} blurOnSelect clearOnBlur noOptionsText={tNav('noPageWithThisName')} getOptionLabel={(p) => p.label} getOptionKey={(p) => p.path} onChange={(_, p) => { if (p) navigate(p.path); }}
      sx={{ display: { xs: 'none', md: 'block' }, width: { md: 230, lg: 340 }, mx: 2 }}
      renderInput={(params) => <TextField {...params} placeholder={tNav('searchForAPage')} slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-label': tNav('searchForAPageInThe') }, input: { ...params.slotProps.input, startAdornment: <InputAdornment position="start"><SearchRoundedIcon fontSize="small" /></InputAdornment> } }} />}
    />
  );
}
