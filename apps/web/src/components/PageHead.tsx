import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { PageHeader } from './dashboard/DashboardKit';

export const PageHead = ({ icon, title, note }: { icon: ReactNode; title: string; note: string }) => <PageHeader icon={icon}><Box><Typography variant="h5">{title}</Typography><Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{note}</Typography></Box></PageHeader>;
export const Tile = ({ label, value, bad }: { label: string; value: string | number; bad?: boolean }) => <Box sx={{ p: 1.5, border: '1px solid', borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper' }}><Typography color="text.secondary" sx={{ fontSize: 12.5 }}>{label}</Typography><Typography sx={{ fontSize: 22, fontWeight: 800 }} color={bad ? 'error.main' : undefined}>{value}</Typography></Box>;
export const Tiles = ({ children }: { children: ReactNode }) => <Box sx={{ display: 'grid', gap: 1.25, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(auto-fit, minmax(150px, 1fr))' } }}>{children}</Box>;
