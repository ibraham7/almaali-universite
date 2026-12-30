import { tc } from '../i18n';
import { useEffect, useState } from 'react';
import { Box, CircularProgress } from '@mui/material';
import { Outlet, useLocation } from 'react-router-dom';
import { accessApi } from '../api/access';
import { useAuth } from '../auth/AuthContext';
import { canOpenStaffPage, staffPageOf } from '../auth/staffPages';
import Alert from '../components/FeedbackAlert';

// يفتح الصفحة لمن يملك إحدى صلاحياتها، ولغيره رسالة واضحة. الخادم يفحص الصلاحية والنطاق في كل طلب أيضاً.
export default function StaffPageGate() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const page = staffPageOf(pathname);
  const [perms, setPerms] = useState<Set<string> | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);
  useEffect(() => {
    let alive = true;
    accessApi.me().then((p) => { if (alive) { setIsTeacher(Boolean(p.isTeacher)); setPerms(new Set(p.effective.filter((e) => !e.denied).map((e) => e.key))); } }).catch(() => { if (alive) setPerms(new Set()); });
    return () => { alive = false; };
  }, []);
  if (!page || canOpenStaffPage(user, page, perms, isTeacher)) return <Outlet context={{ perms, admin: (user?.roles?.length ? user.roles : [user?.role]).includes('SYSTEM_ADMIN') }} />;
  if (!perms) return <Box sx={{ py: 6, textAlign: 'center' }}><CircularProgress size={28} /></Box>;
  return <Alert inline severity="info">{tc('youDoNotHavePermissionFor')}</Alert>;
}
