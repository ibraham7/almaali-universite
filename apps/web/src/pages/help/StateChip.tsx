import { Chip } from '@mui/material';
import { TONES } from '../../theme/theme';
import { PANEL_STATE, type PanelState } from './helpApi';

const TONE = { DONE: TONES.green, PROGRESS: TONES.gold, NONE: { main: '#5E6E7E', soft: '#EEF1F4' } };
export const StateChip = ({ state, percent }: { state: PanelState; percent: number }) => <Chip size="small" label={state === 'NONE' ? PANEL_STATE.NONE : `${PANEL_STATE[state]} ${percent}%`} sx={{ bgcolor: TONE[state].soft, color: TONE[state].main, fontWeight: 700, fontSize: 11.5 }} />;
