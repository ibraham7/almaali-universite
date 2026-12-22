import { useCallback, useState } from 'react';
import Alert from '../../components/FeedbackAlert';
import { accessError } from '../../api/access';

// رسائل النجاح والخطأ لكل صفحة.
export function useFeedback() {
  const [err, setErr] = useState(''); const [ok, setOk] = useState('');
  const run = useCallback(async (fn: () => Promise<unknown>, done?: string) => { setErr(''); setOk(''); try { await fn(); if (done) setOk(done); return true; } catch (e) { setErr(accessError(e)); return false; } }, []);
  const node = <>{err && <Alert severity="error" onClose={() => setErr('')}>{err}</Alert>}{ok && <Alert severity="success" onClose={() => setOk('')}>{ok}</Alert>}</>;
  return { run, node, setOk, setErr };
}
