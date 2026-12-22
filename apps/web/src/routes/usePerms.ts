import { useOutletContext } from 'react-router-dom';

// صلاحيات المستخدم الفعلية داخل صفحات StaffPageGate (جلبها الحارس مسبقاً). مدير النظام يملكها كلها.
export function usePerms() { const c = useOutletContext<{ perms: Set<string> | null; admin: boolean }>(); return (...keys: string[]) => c.admin || keys.some((k) => c.perms?.has(k)); }
