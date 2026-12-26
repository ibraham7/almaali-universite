import type { ReactNode } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { universityColors as C } from '../../theme/theme';

export const Card = ({ title, icon, action, children }: { title: string; icon: ReactNode; action?: ReactNode; children: ReactNode }) => (
  <Paper elevation={0} sx={{ p: { xs: 1.5, md: 2 }, borderRadius: '16px', border: `1px solid ${C.border}`, boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.5, '& > svg': { color: C.blue, fontSize: 26 } }}>{icon}<Typography component="h2" sx={{ flex: 1, fontSize: { xs: 15, md: 17 }, fontWeight: 800, color: C.navyDark, whiteSpace: 'nowrap' }}>{title}</Typography>{action}</Box>
    <Box sx={{ flex: 1, minWidth: 0 }}>{children}</Box>
  </Paper>
);
