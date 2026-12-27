import { Box, Button } from '@mui/material';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { followPath, isSuper, superCanOpen } from '../auth/superPages';
import Alert from '../components/FeedbackAlert';

// يمنع مدير النظام الأعلى من اللوحات التشغيلية بأي طريق (رابط، إشعار، عنوان مباشر)، ويدلّه على صفحة المتابعة.
export default function SuperGate() {
  const { user } = useAuth(); const { pathname, search } = useLocation();
  if (!isSuper(user) || superCanOpen(pathname, search)) return <Outlet />;
  return (
    <Box sx={{ display: 'grid', gap: 2, justifyItems: 'start' }}>
      <Alert inline severity="info">هذه لوحة تشغيلية يعمل عليها موظفو الوحدة. حساب مدير النظام الأعلى للمتابعة والاطلاع.</Alert>
      <Button component={Link} to={followPath(pathname)} variant="contained">متابعة الوحدة</Button>
    </Box>
  );
}
