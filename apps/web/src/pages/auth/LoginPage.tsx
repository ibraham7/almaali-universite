import { useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';

import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  InputAdornment,
  Link as MuiLink,
  TextField,
  Typography,
} from '@mui/material';
import { keyframes } from '@mui/material/styles';

import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import CalendarMonthRoundedIcon from '@mui/icons-material/CalendarMonthRounded';
import HelpOutlineRoundedIcon from '@mui/icons-material/HelpOutlineRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import KeyboardCapslockRoundedIcon from '@mui/icons-material/KeyboardCapslockRounded';

import {
  Link,
  Navigate,
  useNavigate,
} from 'react-router-dom';

import { useAuth } from '../../auth/AuthContext';
import { MfaCodeStep, MfaSetupStep } from './MfaPanels';
import { mfaErrorText } from './mfaError';
import axios from 'axios';

// كل الأدوار تبدأ من الصفحة الرئيسية، ومنها تنتقل لبقية الأقسام من القائمة.
const DEFAULT_ROUTE = '/dashboard';

const NAVY = '#041F3C';
const NAVY_MID = '#0B4277';
const GOLD = '#D8AA4B';
const GOLD_DARK = '#B98B31';

// حركة الواجهة: تُطبَّق فقط لمن لا يفضّل تقليل الحركة.
const rise = keyframes`from { opacity: 0; transform: translateY(18px) scale(.98); } to { opacity: 1; transform: none; }`;
const fade = keyframes`from { opacity: 0; transform: translateX(14px); } to { opacity: 1; transform: none; }`;
const bob = keyframes`0%,100% { transform: translateY(0); } 50% { transform: translateY(-5px); }`;
const shake = keyframes`0%,100% { transform: none; } 20% { transform: translateX(-8px); } 40% { transform: translateX(7px); } 60% { transform: translateX(-5px); } 80% { transform: translateX(3px); }`;
const MOTION = '@media (prefers-reduced-motion: no-preference)';

type Portal = 'student' | 'staff';
type View = 'portal' | Portal;

// البوابة تحديد واجهة فقط: أي حساب صحيح يدخل من أيّ بوابة ويُوجَّه حسب دوره (الـ API والأمان بلا تغيير).
// إذا اختلفت البوابة عن نوع الحساب نعرض إرشادًا قبل المتابعة.
const isStudentRole = (role: string) => role === 'STUDENT';

const QUICK = [
  { icon: <MenuBookRoundedIcon />, label: 'الخطط الدراسية' },
  { icon: <HowToRegRoundedIcon />, label: 'التسجيل والطلبات' },
  { icon: <InsightsRoundedIcon />, label: 'النتائج والعلامات' },
  { icon: <CalendarMonthRoundedIcon />, label: 'المواعيد والإعلانات' },
];

// خلفية الهوية: تدرّجات كحلية وذهبية وخطوط منحنية. الصورة (اختيارية) تظهر على الجهة اليسرى من public/login-bg.jpg،
// وإن لم يوجد يُتجاهل ويبقى التدرّج وحده.
const BACKGROUND = [
  'radial-gradient(1100px 520px at 18% 8%, rgba(216,170,75,0.20), transparent 62%)',
  'radial-gradient(900px 600px at 85% 90%, rgba(95,149,232,0.28), transparent 60%)',
  'linear-gradient(180deg, rgba(4,31,60,0.62) 0%, rgba(11,66,119,0.55) 55%, rgba(4,31,60,0.82) 100%)',
  'linear-gradient(135deg, #041F3C 0%, #0B4277 55%, #1B5FA8 100%)',
].join(', ');

function PortalCard({ tone, icon, title, text, delay, onOpen }: { tone: 'gold' | 'navy'; icon: ReactNode; title: string; text: string; delay: number; onOpen: () => void }) {
  const gold = tone === 'gold';
  return (
    <Box
      sx={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.25,
        p: { xs: 2.5, md: 2.25 }, borderRadius: '18px',
        border: `1px solid ${gold ? 'rgba(216,170,75,0.45)' : 'rgba(11,66,119,0.18)'}`,
        background: gold
          ? 'linear-gradient(180deg, #FFF8E8 0%, #FBEFD2 100%)'
          : 'linear-gradient(180deg, #F2F7FF 0%, #DDE9FA 100%)',
        boxShadow: '0 10px 28px rgba(4,31,60,0.10)',
        cursor: 'pointer', transition: 'transform .25s ease, box-shadow .25s ease, border-color .25s ease',
        '&:hover, &:focus-within': { transform: 'translateY(-6px)', borderColor: gold ? GOLD : NAVY_MID, boxShadow: gold ? '0 18px 38px rgba(185,139,49,0.30)' : '0 18px 38px rgba(11,66,119,0.28)' },
        '&:active': { transform: 'translateY(-2px) scale(.99)' },
        '&:hover .portal-icon, &:focus-within .portal-icon': { transform: 'scale(1.12) rotate(-4deg)' },
        '&:hover .MuiButton-endIcon, &:focus-within .MuiButton-endIcon': { transform: 'translateX(-5px)' },
        [MOTION]: { animation: `${rise} .6s ${delay}ms backwards cubic-bezier(.2,.8,.2,1)` },
      }}
      onClick={onOpen}
    >
      <Box className="portal-icon" sx={{ color: gold ? GOLD_DARK : NAVY_MID, transition: 'transform .3s ease', '& svg': { fontSize: { xs: 52, md: 50 } }, [MOTION]: { animation: `${bob} 3.4s ${delay}ms ease-in-out infinite` } }}>{icon}</Box>
      <Typography component="h2" sx={{ fontSize: { xs: 18, md: 20 }, fontWeight: 800, color: NAVY }}>{title}</Typography>
      <Typography sx={{ fontSize: 13.5, lineHeight: 1.9, color: '#3B4A5E', flex: 1, maxWidth: 230 }}>{text}</Typography>
      <Button
        fullWidth variant="contained" onClick={(event) => { event.stopPropagation(); onOpen(); }} endIcon={<ArrowBackRoundedIcon />}
        sx={{
          mt: 1, minHeight: 46, borderRadius: '12px', fontWeight: 700, color: '#fff', boxShadow: 'none', '& .MuiButton-endIcon': { transition: 'transform .25s ease' },
          background: gold ? `linear-gradient(90deg, ${GOLD_DARK}, ${GOLD})` : `linear-gradient(90deg, ${NAVY}, ${NAVY_MID})`,
          '&:hover': { boxShadow: '0 8px 18px rgba(4,31,60,0.25)', background: gold ? `linear-gradient(90deg, #A67A26, ${GOLD_DARK})` : `linear-gradient(90deg, #03162B, ${NAVY})` },
        }}
      >
        تسجيل الدخول
      </Button>
    </Box>
  );
}

export default function LoginPage() {
  const showTestLogins =
    import.meta.env.VITE_ENABLE_TEST_LOGINS === 'true' &&
    import.meta.env.MODE !== 'production';
  const navigate = useNavigate();

  const { login, startSession, isAuthenticated, user } = useAuth();

  const [view, setView] = useState<View>('portal');
  const [showPassword, setShowPassword] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [errorTick, setErrorTick] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // إرشاد عند دخول حساب من بوابة لا تخصّه: يُعرض قبل المتابعة للوحة المناسبة.
  const [notice, setNotice] = useState('');

  // بعد كلمة السر: قد نحتاج رمز المصادقة الثنائية أو إعدادها لأول مرة.
  const [stage, setStage] = useState<{ kind: 'credentials' } | { kind: 'mfa' | 'setup'; token: string }>({ kind: 'credentials' });

  if (isAuthenticated && user && !notice) {
    return <Navigate to={DEFAULT_ROUTE} replace />;
  }

  const finish = (role: string) => {
    const fromStudentPortal = view === 'student';
    const mismatch = view !== 'portal' && fromStudentPortal !== isStudentRole(role);
    if (mismatch) {
      setNotice(
        isStudentRole(role)
          ? 'هذا حساب طالب، وبوابة الطلاب هي المخصّصة له. سنوجّهك إلى لوحتك.'
          : 'هذا حساب موظف أو إدارة، وبوابة الموظفين والإدارة هي المخصّصة له. سنوجّهك إلى لوحتك.',
      );
      return;
    }
    navigate(DEFAULT_ROUTE, { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const outcome = await login({ username, password });
      if (outcome.kind !== 'session') {
        setPassword('');
        setStage({ kind: outcome.kind, token: outcome.token });
        return;
      }
      finish(outcome.user.role);
    } catch (cause) {
      setErrorTick((n) => n + 1);
      // رسالة القفل المؤقت (429) تُعرض كما هي ليعرف المستخدم السبب.
      setError(
        axios.isAxiosError(cause) && cause.response?.status === 429
          ? mfaErrorText(cause)
          : 'تعذر تسجيل الدخول. تأكد من اسم المستخدم وكلمة المرور.',
      );
    } finally {
      setLoading(false);
    }
  };

  const finishSession = (session: Parameters<typeof startSession>[0]) => {
    finish(startSession(session).role);
  };

  const back = () => {
    setView('portal'); setError(''); setPassword(''); setShowPassword(false); setStage({ kind: 'credentials' });
  };

  // إزاحة خفيفة للتوهّجات الخلفية مع حركة الفأرة (تتجاهلها اللمس وتقليل الحركة عبر CSS)
  const onMove = (event: MouseEvent<HTMLDivElement>) => {
    const node = root.current;
    if (!node) return;
    node.style.setProperty('--mx', String((event.clientX / window.innerWidth - 0.5) * 2));
    node.style.setProperty('--my', String((event.clientY / window.innerHeight - 0.5) * 2));
  };

  const isStudent = view === 'student';
  const labelSx = { display: 'block', fontSize: 13, fontWeight: 600, mb: 0.8 } as const;

  return (
    <Box
      ref={root} onMouseMove={onMove}
      sx={{
        '--mx': 0, '--my': 0,
        minHeight: '100dvh', position: 'relative', overflow: 'hidden', color: '#fff',
        background: BACKGROUND, backgroundSize: 'cover', backgroundPosition: 'center',
        display: 'flex', flexDirection: 'column',
        // خطوط منحنية ذهبية على طريقة الصورة المرجعية
        '&::before': {
          content: '""', position: 'absolute', insetInline: '-10%', bottom: '-18%', height: '46%', pointerEvents: 'none',
          borderTop: '3px solid rgba(216,170,75,0.55)', borderRadius: '50% 50% 0 0 / 100% 100% 0 0', transform: 'rotate(-3deg)',
        },
        '&::after': {
          content: '""', position: 'absolute', insetInline: '-10%', bottom: '-24%', height: '46%', pointerEvents: 'none',
          borderTop: '1px solid rgba(255,255,255,0.28)', borderRadius: '50% 50% 0 0 / 100% 100% 0 0', transform: 'rotate(-3deg)',
        },
      }}
    >
      {/* صورة الجهة اليسرى: إضاءة مرفوعة وتلاشٍ نحو الوسط. إن لم يوجد الملف تبقى التدرّجات وحدها. */}
      <Box
        aria-hidden
        sx={{
          display: { xs: 'none', md: 'block' }, position: 'absolute', top: 0, bottom: 0, left: 0, width: '46%', pointerEvents: 'none',
          backgroundImage: 'url(/login-bg.jpg)', backgroundSize: 'cover', backgroundPosition: 'center',
          filter: 'brightness(1.28) contrast(1.06) saturate(1.12)',
          WebkitMaskImage: 'linear-gradient(to left, transparent 0%, rgba(0,0,0,0.55) 30%, #000 70%)',
          maskImage: 'linear-gradient(to left, transparent 0%, rgba(0,0,0,0.55) 30%, #000 70%)',
        }}
      />
      {/* لمسة ضوء دافئة فوق الصورة لتحسين الإضاءة */}
      <Box aria-hidden sx={{ display: { xs: 'none', md: 'block' }, position: 'absolute', top: 0, bottom: 0, left: 0, width: '46%', pointerEvents: 'none', background: 'radial-gradient(ellipse at 30% 25%, rgba(255,226,160,0.30), transparent 60%), linear-gradient(180deg, rgba(4,31,60,0) 55%, rgba(4,31,60,0.55) 100%)' }} />
      {/* العبارة على الجهة اليسرى */}
      <Box sx={{ display: { xs: 'none', lg: 'flex' }, position: 'absolute', left: 64, bottom: '22%', width: '28%', maxWidth: 420, zIndex: 1, flexDirection: 'column', gap: 1.5, pointerEvents: 'none' }}>
        <Box sx={{ width: 56, height: 3, borderRadius: 2, background: `linear-gradient(90deg, ${GOLD}, transparent)` }} />
        <Typography sx={{ fontSize: 34, fontWeight: 800, lineHeight: 1.6, color: '#fff', textShadow: '0 2px 18px rgba(2,15,32,0.65)' }}>
          من رحاب المعرفة...
          <Box component="span" sx={{ display: 'block', color: '#F3D58B' }}>نصنع المستقبل</Box>
        </Typography>
      </Box>

      {/* توهّجات متحركة بالخلفية */}
      <Box aria-hidden sx={{ position: 'absolute', width: 520, height: 520, borderRadius: '50%', top: '-12%', insetInlineStart: '-8%', pointerEvents: 'none', background: 'radial-gradient(circle, rgba(216,170,75,0.22), transparent 65%)', [MOTION]: { transform: 'translate(calc(var(--mx) * 26px), calc(var(--my) * 18px))', transition: 'transform .35s ease-out' } }} />
      <Box aria-hidden sx={{ position: 'absolute', width: 640, height: 640, borderRadius: '50%', bottom: '-20%', insetInlineEnd: '-10%', pointerEvents: 'none', background: 'radial-gradient(circle, rgba(95,149,232,0.30), transparent 65%)', [MOTION]: { transform: 'translate(calc(var(--mx) * -34px), calc(var(--my) * -22px))', transition: 'transform .35s ease-out' } }} />

      {/* الشريط العلوي: الشعار + شعار النص */}
      <Box sx={{ position: 'relative', zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, px: { xs: 2, md: 6 }, pt: { xs: 2, md: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box component="img" src="/logo-white.webp" alt="شعار جامعة المعالي" sx={{ width: { xs: 48, md: 62 }, height: { xs: 48, md: 62 }, objectFit: 'contain' }} />
          <Box>
            <Typography sx={{ fontSize: { xs: 18, md: 22 }, fontWeight: 800, lineHeight: 1.3 }}>جامعة المعالي</Typography>
            <Typography sx={{ fontSize: 11, letterSpacing: 1.6, opacity: 0.8 }}>ALMAALI UNIVERSITY</Typography>
          </Box>
        </Box>
        <Typography sx={{ display: { xs: 'none', md: 'block', lg: 'none' }, fontSize: 22, fontWeight: 700, color: '#F3D58B', fontStyle: 'italic', textShadow: '0 2px 14px rgba(2,15,32,0.85)' }}>بالعلم .. نصنع المستقبل</Typography>
      </Box>

      {/* البطاقة الزجاجية */}
      <Box sx={{ position: 'relative', zIndex: 1, flex: 1, display: 'flex', alignItems: 'center', justifyContent: { xs: 'center', md: 'flex-start' }, px: { xs: 2, md: 6, lg: 10 }, py: { xs: 3, md: 1.5 } }}>
        <Box
          sx={{
            width: '100%', maxWidth: view === 'portal' ? 640 : 460, color: NAVY, borderRadius: '26px',
            p: { xs: 2.5, md: 3 }, backdropFilter: 'blur(14px)', WebkitBackdropFilter: 'blur(14px)',
            background: 'rgba(255,255,255,0.90)', border: '1px solid rgba(255,255,255,0.7)',
            boxShadow: '0 24px 70px rgba(2,15,32,0.45), inset 0 0 0 1px rgba(216,170,75,0.35)',
            transition: 'max-width .25s ease',
            [MOTION]: { animation: `${rise} .7s backwards cubic-bezier(.2,.8,.2,1)` },
          }}
        >
          <Box key={notice ? 'notice' : view + stage.kind} sx={{ [MOTION]: { animation: `${fade} .35s backwards ease-out` } }}>
          {notice ? (
            <Box sx={{ textAlign: 'center' }}>
              <Alert severity="info" sx={{ mb: 3, textAlign: 'start' }}>{notice}</Alert>
              <Button variant="contained" onClick={() => navigate(DEFAULT_ROUTE, { replace: true })} endIcon={<ArrowBackRoundedIcon />} sx={{ minHeight: 48, px: 4 }}>متابعة</Button>
            </Box>
          ) : view === 'portal' ? (
            <>
              <Box sx={{ textAlign: 'center', mb: { xs: 3, md: 2 } }}>
                <Typography sx={{ fontSize: { xs: 16, md: 18 }, fontWeight: 600, color: '#3B4A5E' }}>مرحباً بكم في</Typography>
                <Typography component="h1" sx={{ fontSize: { xs: 24, md: 28 }, fontWeight: 800, lineHeight: 1.5, color: NAVY }}>بوابة جامعة المعالي الإلكترونية</Typography>
                <Box sx={{ width: 90, height: 2, mx: 'auto', my: 1.5, background: `linear-gradient(90deg, transparent, ${GOLD}, transparent)` }} />
                <Typography sx={{ fontSize: 14, color: '#4A5A70' }}>منصة موحدة لخدمات أكاديمية وإدارية متكاملة</Typography>
              </Box>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                <PortalCard tone="gold" icon={<SchoolRoundedIcon />} title="بوابة الطلاب" text="للاستفادة من الخدمات الأكاديمية والطلابية" delay={120} onOpen={() => setView('student')} />
                <PortalCard tone="navy" icon={<GroupsRoundedIcon />} title="بوابة الموظفين والإدارة" text="للوصول إلى لوحات التحكم والخدمات الإدارية والأكاديمية" delay={260} onOpen={() => setView('staff')} />
              </Box>
              <Box sx={{ mt: { xs: 3, md: 2 }, display: 'flex', justifyContent: 'center' }}>
                <MuiLink component={Link} to="/contact" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, color: NAVY, fontWeight: 600, fontSize: 14 }}>
                  <HelpOutlineRoundedIcon fontSize="small" /> هل تحتاج إلى مساعدة؟
                </MuiLink>
              </Box>
            </>
          ) : stage.kind !== 'credentials' ? (
            stage.kind === 'mfa'
              ? <MfaCodeStep token={stage.token} onSession={finishSession} onBack={back} />
              : <MfaSetupStep token={stage.token} onSession={finishSession} onBack={back} />
          ) : (
            <Box component="form" onSubmit={handleSubmit}>
              <Button onClick={back} startIcon={<ArrowForwardRoundedIcon />} sx={{ mb: 2, color: NAVY_MID, fontWeight: 600 }}>الرجوع إلى البوابة</Button>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 2.5 }}>
                <Box sx={{ width: 50, height: 50, borderRadius: '14px', display: 'grid', placeItems: 'center', bgcolor: isStudent ? 'rgba(216,170,75,0.2)' : 'rgba(11,66,119,0.12)', color: isStudent ? GOLD_DARK : NAVY_MID, '& svg': { fontSize: 30 } }}>
                  {isStudent ? <SchoolRoundedIcon /> : <GroupsRoundedIcon />}
                </Box>
                <Box>
                  <Typography component="h1" sx={{ fontSize: 22, fontWeight: 800 }}>{isStudent ? 'دخول الطلاب' : 'دخول الموظفين والإدارة'}</Typography>
                  <Typography sx={{ fontSize: 13, color: '#4A5A70' }}>{isStudent ? 'أدخل الرقم الجامعي وكلمة المرور.' : 'أدخل اسم المستخدم أو البريد وكلمة المرور.'}</Typography>
                </Box>
              </Box>

              {showTestLogins && <Alert severity="info" sx={{ mb: 2 }}>دخول الاختبار: 01 / 01 للمدير، 02 / 02 للمرشد، 03 / 03 للطالب.</Alert>}
              {error && <Alert key={errorTick} severity="error" sx={{ mb: 2.5, [MOTION]: { animation: `${shake} .45s backwards` } }}>{error}</Alert>}

              <Typography component="label" htmlFor="login-username" sx={labelSx}>{isStudent ? 'الرقم الجامعي' : 'اسم المستخدم أو البريد'}</Typography>
              <TextField
                id="login-username" fullWidth required autoFocus
                placeholder={isStudent ? 'الرقم الجامعي' : showTestLogins ? 'البريد أو اسم المستخدم أو 01 / 02' : 'اسم المستخدم أو بريد موظف الجامعة'}
                value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username"
                slotProps={{ htmlInput: { inputMode: isStudent || showTestLogins ? 'text' : 'email' } }}
                sx={{ mb: 2.5 }}
              />

              <Typography component="label" htmlFor="login-password" sx={labelSx}>كلمة المرور</Typography>
              <TextField
                id="login-password" fullWidth required type={showPassword ? 'text' : 'password'} placeholder="أدخل كلمة المرور"
                value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password"
                onKeyUp={(event) => setCapsOn(event.getModifierState('CapsLock'))} onBlur={() => setCapsOn(false)}
                slotProps={{ input: { endAdornment: (
                  <InputAdornment position="end">
                    <IconButton edge="end" size="small" aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} onClick={() => setShowPassword((v) => !v)}>
                      {showPassword ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                    </IconButton>
                  </InputAdornment>
                ) } }}
                sx={{ mb: capsOn ? 1 : 3 }}
              />
              {capsOn && <Typography role="status" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 2, fontSize: 12.5, color: '#9A6B12' }}><KeyboardCapslockRoundedIcon fontSize="small" /> زر الأحرف الكبيرة (Caps Lock) مفعّل</Typography>}

              <Button
                fullWidth variant="contained" type="submit" disabled={loading}
                endIcon={!loading ? <ArrowBackRoundedIcon /> : undefined}
                sx={{ minHeight: 50, fontSize: 15, background: isStudent ? `linear-gradient(90deg, ${GOLD_DARK}, ${GOLD})` : `linear-gradient(90deg, ${NAVY}, ${NAVY_MID})`, boxShadow: 'none' }}
              >
                {loading ? <CircularProgress size={22} color="inherit" /> : 'دخول إلى النظام'}
              </Button>
              {isStudent && (
                <Typography align="center" sx={{ mt: 2, fontSize: 14 }}>
                  طالب ولا تملك حسابًا؟{' '}
                  <Link to="/signup" style={{ color: NAVY_MID, fontWeight: 700 }}>إنشاء حساب</Link>
                </Typography>
              )}
            </Box>
          )}
          </Box>
        </Box>
      </Box>

      {/* صف الأيقونات السفلي + سطر الجامعة */}
      <Box sx={{ position: 'relative', zIndex: 1, px: { xs: 2, md: 6 }, pb: { xs: 2, md: 3 } }}>
        <Box sx={{ display: { xs: 'none', md: 'flex' }, justifyContent: 'center', gap: 5, mb: 1 }}>
          {QUICK.map((q) => (
            <Box key={q.label} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.5, color: '#F3D58B', cursor: 'default', transition: 'transform .25s ease, filter .25s ease', '&:hover': { transform: 'translateY(-4px)', filter: 'drop-shadow(0 4px 10px rgba(216,170,75,0.6))' }, '& svg': { fontSize: 26 } }}>
              {q.icon}
              <Typography sx={{ fontSize: 12.5, color: '#fff' }}>{q.label}</Typography>
            </Box>
          ))}
        </Box>
        <Typography align="center" sx={{ fontSize: 12, opacity: 0.8 }}>جامعة المعالي .. خيارك نحو التميز · جميع الحقوق محفوظة © جامعة المعالي</Typography>
      </Box>
    </Box>
  );
}
