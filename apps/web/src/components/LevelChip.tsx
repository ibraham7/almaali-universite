import { Chip } from '@mui/material';
import { levelStyle } from './notificationLevel';

// وسم مستوى تنبيه المهلة؛ لا يظهر لباقي الإشعارات.
export default function LevelChip({ level, onDark = false }: { level?: string | null; onDark?: boolean }) {
  const style = levelStyle(level);
  if (!style) return null;
  return (
    <Chip
      size="small" label={style.label} data-testid={`level-${level}`}
      sx={{ height: 20, fontSize: 11, fontWeight: 800, mb: 0.5, borderRadius: '6px', ...(onDark ? { bgcolor: '#FFFFFF', color: style.colors.main } : { bgcolor: style.colors.soft, color: style.colors.main, border: `1px solid ${style.colors.line}` }) }}
    />
  );
}
