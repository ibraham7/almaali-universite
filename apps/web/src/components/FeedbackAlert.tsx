import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Alert as MuiAlert, Snackbar, type AlertProps } from '@mui/material';

// تنبيهات التغذية الراجعة (نجاح/خطأ، وأي تنبيه قابل للإغلاق) تظهر نافذة منبثقة ثابتة أعلى الشاشة
// بدل شريط داخل الصفحة قد يكون خارج مجال الرؤية عند التمرير. التنبيهات الثابتة (معلومة/تحذير بلا إغلاق) والتي فيها أزرار تبقى داخل الصفحة.
// إن أردت إبقاء تنبيه داخل الصفحة مرّر inline.

interface Toast { id: number; severity: 'success' | 'info' | 'warning' | 'error'; content: ReactNode }
type Listener = (toast: Toast) => void;
let listener: Listener | null = null;
let counter = 0;
let lastKey = '';
let lastAt = 0;

const textOf = (node: ReactNode): string => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
};

function push(severity: Toast['severity'], content: ReactNode, key: string) {
  const now = Date.now();
  // يمنع تكرار الرسالة نفسها خلال ثانية (إعادة التركيب أو الوضع الصارم).
  if (key === lastKey && now - lastAt < 1000) return;
  lastKey = key; lastAt = now;
  counter += 1;
  listener?.({ id: counter, severity, content });
}

export default function Alert(props: AlertProps & { inline?: boolean }) {
  const { inline, severity, children, action, onClose, ...rest } = props;
  const level = severity ?? 'success';
  const toasted = !inline && !action && (level === 'error' || level === 'success' || Boolean(onClose));
  const key = `${level}|${textOf(children)}`;
  useEffect(() => {
    if (toasted && textOf(children)) push(level, children, key);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toasted, key]);
  if (toasted) return null;
  return <MuiAlert severity={severity} action={action} onClose={onClose} {...rest}>{children}</MuiAlert>;
}

const DURATION: Record<Toast['severity'], number> = { success: 3500, info: 5000, warning: 7000, error: 8000 };

// يُركَّب مرة واحدة في التطبيق ويعرض آخر تنبيه.
export function ToastHost() {
  const [toast, setToast] = useState<Toast | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    listener = (next) => { setToast(next); setOpen(true); };
    return () => { listener = null; };
  }, []);
  return (
    <Snackbar
      key={toast?.id}
      open={open}
      autoHideDuration={toast ? DURATION[toast.severity] : 4000}
      onClose={(_, reason) => { if (reason !== 'clickaway') setOpen(false); }}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      sx={{ top: { xs: 72, sm: 84 } }}
    >
      <MuiAlert
        severity={toast?.severity ?? 'info'}
        variant="filled"
        onClose={() => setOpen(false)}
        sx={{ minWidth: { xs: 280, sm: 380 }, maxWidth: 'min(92vw, 600px)', alignItems: 'center', fontWeight: 600, boxShadow: '0 12px 36px rgba(0,0,0,0.22)' }}
      >
        {toast ? Children.toArray(toast.content) : null}
      </MuiAlert>
    </Snackbar>
  );
}
