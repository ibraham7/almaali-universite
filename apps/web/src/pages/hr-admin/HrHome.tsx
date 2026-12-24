import Alert from '../../components/FeedbackAlert';
import HrDashboard from './HrDashboard';
import { Busy } from './HrKit';
import { useGet, type HrOptions } from './hrApi';

// إحصائيات الموارد البشرية في الصفحة الرئيسية لمن يملك صلاحيتها (نفس لوحة الموارد البشرية وبنطاق صاحبها).
export default function HrHome({ keys }: { keys: Set<string> }) {
  const { data: o, err } = useGet<HrOptions>('/options');
  if (err && !o) return <Alert inline severity="error">{err}</Alert>;
  return o ? <HrDashboard o={o} can={(k) => keys.has(k)} /> : <Busy />;
}
