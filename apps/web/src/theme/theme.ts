import { dir, isRtl, start } from '../i18n';
import { createTheme } from '@mui/material/styles';

export const universityColors = {
  navy: '#073763',
  navyDark: '#042746',
  navyLight: '#155A91',

  gold: '#D5AA55',
  goldDark: '#AA7D2E',
  goldLight: '#FBF3E2',

  background: '#F4F6F9',
  paper: '#FFFFFF',

  text: '#172B3A',
  textSecondary: '#687987',

  border: '#E1E7EC',
  softBlue: '#EDF4FA',
  softGold: '#FCF7ED',

  // ألوان الوحدات (بطاقات المؤشرات والوحدات): أزرق، أخضر، ذهبي
  blue: '#2D63B8',
  blueSoft: '#EAF1FB',
  green: '#2E8A5F',
  greenSoft: '#E8F5EE',
  goldSoft: '#FBF3E2',
};

// نغمة لون موحّدة للبطاقات: main للأيقونة والعنوان، soft للخلفية، line للحدود.
export type Tone = 'blue' | 'green' | 'gold' | 'navy' | 'red';
export const TONES: Record<Tone, { main: string; soft: string; line: string }> = {
  blue: { main: universityColors.blue, soft: universityColors.blueSoft, line: '#CFDDF3' },
  green: { main: universityColors.green, soft: universityColors.greenSoft, line: '#CDE7D9' },
  gold: { main: universityColors.goldDark, soft: universityColors.goldSoft, line: '#EFDDB8' },
  navy: { main: universityColors.navy, soft: universityColors.softBlue, line: '#D3E0EC' },
  red: { main: '#C84D57', soft: '#FCEDEE', line: '#F2CDD0' },
};

export const theme = createTheme({
  direction: dir,

  palette: {
    mode: 'light',

    primary: {
      main: universityColors.navy,
      dark: universityColors.navyDark,
      light: universityColors.navyLight,
      contrastText: '#FFFFFF',
    },

    secondary: {
      main: universityColors.gold,
      dark: universityColors.goldDark,
      light: universityColors.goldLight,
      contrastText: universityColors.navyDark,
    },

    background: {
      default: universityColors.background,
      paper: universityColors.paper,
    },

    text: {
      primary: universityColors.text,
      secondary: universityColors.textSecondary,
    },

    divider: universityColors.border,

    success: {
      main: '#2F7D5A',
    },

    warning: {
      main: '#C28A2E',
    },

    error: {
      main: '#C84D57',
    },

    info: {
      main: '#3478B8',
    },
  },

  typography: {
    fontFamily:
      '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif',

    h1: {
      fontWeight: 700,
    },

    h2: {
      fontWeight: 700,
    },

    h3: {
      fontWeight: 700,
    },

    h4: {
      fontWeight: 700,
      color: universityColors.navyDark,
    },

    h5: {
      fontWeight: 700,
      color: universityColors.navyDark,
    },

    h6: {
      fontWeight: 600,
      color: universityColors.navyDark,
    },

    body1: {
      lineHeight: 1.8,
    },

    body2: {
      lineHeight: 1.75,
    },

    button: {
      fontWeight: 600,
      textTransform: 'none',
    },
  },

  shape: {
    borderRadius: 12,
  },

  components: {
    MuiCssBaseline: {
      styleOverrides: {
        html: {
          direction: dir,
        },

        body: {
          direction: dir,
          backgroundColor: universityColors.background,
          color: universityColors.text,
        },

        // Chrome بالعربية يعكس حروف «يوم/شهر/سنة» في خانات التاريخ الفارغة.
        'input::-webkit-datetime-edit-day-field, input::-webkit-datetime-edit-month-field, input::-webkit-datetime-edit-year-field': {
          unicodeBidi: 'isolate !important',
        },

        '#root': {
          minHeight: '100vh',
          direction: dir,
        },
      },
    },

    // أزرار الحوارات: MUI بدون RTL cache يضع المسافة بين الأزرار على الجهة الخاطئة فتلتصق. نستعمل gap بدل الهوامش.
    MuiDialogActions: {
      styleOverrides: {
        root: {
          gap: 8,
          '&&& > :not(style) ~ :not(style)': { marginLeft: 0, marginRight: 0 },
        },
      },
    },

    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },

      styleOverrides: {
        root: {
          minHeight: 44,
          borderRadius: 9,
          paddingInline: 16,
          fontWeight: 600,
          textTransform: 'none',
        },

        // أيقونات الأزرار: MUI بدون RTL cache يعطيها هوامش يمين/يسار مقلوبة فتلتصق بالنص. نستعمل هوامش منطقية (بداية/نهاية).
        startIcon: {
          '&&&': { marginLeft: 0, marginRight: 0, marginInlineStart: -4, marginInlineEnd: 8 },
        },
        endIcon: {
          '&&&': { marginLeft: 0, marginRight: 0, marginInlineStart: 8, marginInlineEnd: -4 },
        },
        sizeSmall: {
          '& .MuiButton-startIcon': { marginInlineStart: -2, marginInlineEnd: 6 },
          '& .MuiButton-endIcon': { marginInlineStart: 6, marginInlineEnd: -2 },
        },

        contained: {
          boxShadow: 'none',

          '&:hover': {
            boxShadow: 'none',
          },
        },

        outlined: {
          borderColor: universityColors.border,

          '&:hover': {
            borderColor: universityColors.navy,
          },
        },
      },
    },

    MuiCard: {
      styleOverrides: {
        root: {
          borderRadius: 16,
          border: `1px solid ${universityColors.border}`,
          boxShadow: '0 4px 16px rgba(5, 39, 70, 0.05)',
          backgroundImage: 'none',
        },
      },
    },

    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
        // اللوحات المحددة (outlined): زوايا وحدود متناسقة مع البطاقات
        outlined: {
          borderRadius: 14,
          borderColor: universityColors.border,
        },
      },
    },

    MuiTableRow: {
      styleOverrides: {
        root: {
          '&.MuiTableRow-hover:hover': { backgroundColor: '#F7F9FC' },
        },
      },
    },

    // التبويبات: مؤشر ذهبي والتبويب النشط بالكحلي
    MuiTabs: {
      styleOverrides: {
        indicator: { height: 3, borderRadius: 3, backgroundColor: universityColors.gold },
      },
    },

    MuiTab: {
      styleOverrides: {
        root: {
          fontWeight: 600,
          minHeight: 46,
          color: universityColors.textSecondary,
          '&.Mui-selected': { color: universityColors.navyDark, fontWeight: 800 },
        },
      },
    },

    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontSize: 18,
          fontWeight: 800,
          color: universityColors.navyDark,
          borderBottom: `1px solid ${universityColors.border}`,
          marginBottom: 12,
        },
      },
    },

    MuiTextField: {
      defaultProps: {
        size: 'small',
      },
    },

    // القوائم المنسدلة بنفس ارتفاع حقول النص (40px) حتى تتناسق الحقول المتجاورة.
    MuiFormControl: {
      defaultProps: {
        size: 'small',
      },
    },

    MuiSelect: {
      defaultProps: {
        size: 'small',
      },
      // السهم يسارًا والنص يمينًا (MUI تضع السهم يمينًا افتراضيًا فيتراكب مع النص والتسمية)
      styleOverrides: {
        select: isRtl ? { paddingRight: '14px !important', paddingLeft: '32px !important' } : {},
        icon: isRtl ? { right: 'auto', left: 7 } : {},
      },
    },

    // تباعد موحد: Stack يستخدم gap (يعمل بالاتجاهين) بدل الهوامش الفيزيائية التي تنكسر مع RTL.
    MuiStack: {
      defaultProps: {
        useFlexGap: true,
      },
    },

    MuiFormHelperText: {
      styleOverrides: {
        root: {
          textAlign: start,
        },
      },
    },

    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 9,
          backgroundColor: '#FFFFFF',

          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: universityColors.border,
            textAlign: start,
          },

          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#A9B8C5',
          },

          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: universityColors.navy,
            borderWidth: 1,
          },
        },

        input: {
          textAlign: start,
        },
      },
    },

    MuiIconButton: {
      styleOverrides: {
        root: {
          minWidth: 44,
          minHeight: 44,
          // أزرار أيقونات متجاورة: تباعد موحد (MUI بدون RTL cache لا يقلب الهوامش الفيزيائية).
          '& + .MuiIconButton-root': { marginInlineStart: 8 },
        },
      },
    },

    MuiInputLabel: {
      styleOverrides: {
        root: isRtl ? {
          // التسمية العائمة: نثبّتها يمينًا ونعكس إزاحتها (MUI بدون RTL cache تثبّتها يسارًا)
          left: 'auto',
          right: 0,
          transformOrigin: 'top right',
          '&.MuiInputLabel-outlined': {
            transform: 'translate(-14px, 16px) scale(1)',
            '&.MuiInputLabel-sizeSmall': { transform: 'translate(-14px, 9px) scale(1)' },
            '&.MuiInputLabel-shrink, &[data-shrink="true"]': { transform: 'translate(-14px, -9px) scale(0.75)' },
          },
        } : {},
      },
    },

    MuiTable: {
      styleOverrides: {
        root: {
          direction: dir,
          width: '100%',
        },
      },
    },

    MuiTableContainer: {
      styleOverrides: {
        root: {
          width: '100%',
          overflowX: 'auto',
          WebkitOverflowScrolling: 'touch',
        },
      },
    },

    MuiTableCell: {
      styleOverrides: {
        root: {
          textAlign: start,
          borderColor: universityColors.border,
        },

        head: {
          fontSize: 12.5,
          fontWeight: 800,
          color: universityColors.navyDark,
          backgroundColor: '#F1F5F9',
          borderBottom: `1px solid ${universityColors.border}`,
        },

        body: {
          fontSize: 12.5,
          color: universityColors.text,
        },
      },
    },

    MuiChip: {
      styleOverrides: {
        root: {
          height: 27,
          borderRadius: 7,
          fontWeight: 600,
          fontSize: 11,
        },
        // هوامش الأيقونات بالاتجاه الصحيح (RTL)
        icon: { marginLeft: 0, marginRight: 0, marginInlineStart: 5, marginInlineEnd: -6 },
        deleteIcon: { marginLeft: 0, marginRight: 0, marginInlineStart: -6, marginInlineEnd: 5 },
      },
    },

    MuiAlert: {
      styleOverrides: {
        // الأيقونة بداية السطر ومسافتها نحو النص، وزر الإجراء/الإغلاق بنهايته
        icon: { marginRight: 0, marginInlineEnd: 12 },
        action: { marginLeft: 0, marginRight: 0, paddingLeft: 0, paddingRight: 0, marginInlineStart: 'auto', marginInlineEnd: -8, paddingInlineStart: 16, paddingInlineEnd: 0 },
      },
    },

    MuiInputAdornment: {
      styleOverrides: {
        positionStart: { marginRight: 0, marginInlineEnd: 8 },
        positionEnd: { marginLeft: 0, marginInlineStart: 8 },
      },
    },

    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          fontFamily:
            '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, Arial, sans-serif',
          fontSize: 11,
        },
      },
    },

    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 16,
          '@media (max-width:600px)': {
            width: 'calc(100% - 24px)',
            maxWidth: 'calc(100% - 24px)',
            maxHeight: 'calc(100% - 24px)',
            margin: 12,
            borderRadius: 14,
          },
        },
      },
    },

    MuiMenu: {
      styleOverrides: {
        paper: {
          borderRadius: 10,
          border: `1px solid ${universityColors.border}`,
          boxShadow: '0 10px 35px rgba(5, 39, 70, 0.12)',
        },
      },
    },
  },
});
