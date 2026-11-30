import { Box, Button, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export interface RowActionSlot {
  key: string;
  label: ReactNode;
  // عرض الخانة بالبكسل: ثابت لكل صفوف الجدول فتصطف الأزرار أعمدةً تحت بعضها
  width: number;
  // false = الإجراء غير متاح لهذا الصف: تبقى الخانة محجوزة ويظهر مكانها «—»
  show?: boolean;
  onClick?: () => void;
  href?: string;
  color?: 'primary' | 'success' | 'warning' | 'error' | 'inherit';
  variant?: 'text' | 'outlined' | 'contained';
  disabled?: boolean;
}

// إجراءات صف الجدول بخانات ثابتة: لكل إجراء موقع دائم بغض النظر عن وجود غيره، وإذا غاب يظهر مكانه شرطة «—».
export default function RowActions({ slots }: { slots: RowActionSlot[] }) {
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: slots.map((slot) => `${slot.width}px`).join(' '), alignItems: 'center', justifyItems: 'center', columnGap: 0.5, width: 'max-content' }}>
      {slots.map((slot) => {
        if (slot.show === false) return <Typography key={slot.key} component="span" aria-hidden sx={{ color: 'text.disabled', userSelect: 'none' }}>—</Typography>;
        const link = slot.href ? { component: 'a' as const, href: slot.href, target: '_blank', rel: 'noopener noreferrer' } : {};
        return <Button key={slot.key} size="small" color={slot.color} variant={slot.variant} disabled={slot.disabled} onClick={slot.onClick} {...link} sx={{ whiteSpace: 'nowrap', width: '100%', minWidth: 0, px: 0.5 }}>{slot.label}</Button>;
      })}
    </Box>
  );
}
