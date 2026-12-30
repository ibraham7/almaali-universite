import { dir, joinList, locale } from '../../i18n';
import { SettingRow, SettingValue, WelcomeBanner } from '../../components/dashboard/DashboardKit';
import { Box, Button, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import {
    useCallback,
    useEffect,
    useState,
} from 'react';

import {
    useNavigate,
} from 'react-router-dom';

import axios from 'axios';

import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import SecurityRoundedIcon from '@mui/icons-material/SecurityRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';

import {
    universityColors,
} from '../../theme/theme';

import {
    getUniversities,
    updateUniversitySettings,
    type University,
} from '../../api/university';

interface SettingsForm {
    nameAr: string;

    nameEn: string;

    minGpaForFutureYears: string;

    allowedFutureYears: string;

    requiredElectiveCredits: string;
}

const emptyForm: SettingsForm = {
    nameAr: '',

    nameEn: '',

    minGpaForFutureYears: '',

    allowedFutureYears: '',

    requiredElectiveCredits: '',
};

function getErrorMessage(
    error: unknown,
) {
    if (axios.isAxiosError(error)) {
        const data =
            error.response?.data as
            | {
                message?:
                | string
                | string[];
            }
            | undefined;

        if (
            Array.isArray(
                data?.message,
            )
        ) {
            return joinList(data.message);
        }

        if (
            typeof data?.message ===
            'string'
        ) {
            return data.message;
        }
    }

    if (
        error instanceof Error
    ) {
        return error.message;
    }

    return 'حدث خطأ غير متوقع.';
}

export default function SettingsPage() {
    const navigate =
        useNavigate();

    const [
        university,
        setUniversity,
    ] =
        useState<University | null>(
            null,
        );

    const [form, setForm] =
        useState<SettingsForm>(
            emptyForm,
        );

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [error, setError] =
        useState('');

    const [success, setSuccess] =
        useState('');

    const loadSettings =
        useCallback(async () => {
            try {
                setLoading(true);

                setError('');

                const universities =
                    await getUniversities();

                const currentUniversity =
                    universities[0];

                if (!currentUniversity) {
                    setUniversity(null);

                    setForm(
                        emptyForm,
                    );

                    setError(
                        'لا توجد جامعة مسجلة في النظام.',
                    );

                    return;
                }

                setUniversity(
                    currentUniversity,
                );

                setForm({
                    nameAr:
                        currentUniversity.nameAr,

                    nameEn:
                        currentUniversity.nameEn,

                    minGpaForFutureYears:
                        String(
                            currentUniversity.minGpaForFutureYears,
                        ),

                    allowedFutureYears:
                        String(
                            currentUniversity.allowedFutureYears,
                        ),

                    requiredElectiveCredits:
                        String(
                            currentUniversity.requiredElectiveCredits,
                        ),
                });
            } catch (requestError) {
                setError(
                    getErrorMessage(
                        requestError,
                    ),
                );
            } finally {
                setLoading(false);
            }
        }, []);

    useEffect(() => {
        void loadSettings();
    }, [loadSettings]);

    function updateField(
        field: keyof SettingsForm,
        value: string,
    ) {
        setForm(
            (current) => ({
                ...current,

                [field]: value,
            }),
        );

        setSuccess('');
    }

    async function handleSave() {
        if (!university) {
            return;
        }

        setError('');

        setSuccess('');

        const nameAr =
            form.nameAr.trim();

        const nameEn =
            form.nameEn.trim();

        const minGpa =
            Number(
                form.minGpaForFutureYears,
            );

        const allowedLevels =
            Number(
                form.allowedFutureYears,
            );

        const electiveCredits =
            Number(
                form.requiredElectiveCredits,
            );

        if (!nameAr) {
            setError(
                'اسم الجامعة بالعربية مطلوب.',
            );

            return;
        }

        if (!nameEn) {
            setError(
                'اسم الجامعة بالإنجليزية مطلوب.',
            );

            return;
        }

        if (
            !Number.isFinite(
                minGpa,
            ) ||
            minGpa < 0
        ) {
            setError(
                'حد المعدل يجب أن يكون صفرًا أو أكبر.',
            );

            return;
        }

        if (
            !Number.isInteger(
                allowedLevels,
            ) ||
            allowedLevels < 0
        ) {
            setError(
                'عدد المستويات المستقبلية يجب أن يكون عددًا صحيحًا صفرًا أو أكبر.',
            );

            return;
        }

        if (
            !Number.isInteger(
                electiveCredits,
            ) ||
            electiveCredits < 0
        ) {
            setError(
                'الساعات الاختيارية المطلوبة يجب أن تكون عددًا صحيحًا صفرًا أو أكبر.',
            );

            return;
        }

        try {
            setSaving(true);

            const updated =
                await updateUniversitySettings(
                    university.id,
                    {
                        nameAr,

                        nameEn,

                        minGpaForFutureYears:
                            minGpa,

                        allowedFutureYears:
                            allowedLevels,

                        requiredElectiveCredits:
                            electiveCredits,
                    },
                );

            setUniversity(
                updated,
            );

            setForm({
                nameAr:
                    updated.nameAr,

                nameEn:
                    updated.nameEn,

                minGpaForFutureYears:
                    String(
                        updated.minGpaForFutureYears,
                    ),

                allowedFutureYears:
                    String(
                        updated.allowedFutureYears,
                    ),

                requiredElectiveCredits:
                    String(
                        updated.requiredElectiveCredits,
                    ),
            });

            setSuccess(
                'تم حفظ إعدادات النظام بنجاح.',
            );
        } catch (requestError) {
            setError(
                getErrorMessage(
                    requestError,
                ),
            );
        } finally {
            setSaving(false);
        }
    }

    function handleReset() {
        if (!university) {
            return;
        }

        setForm({
            nameAr:
                university.nameAr,

            nameEn:
                university.nameEn,

            minGpaForFutureYears:
                String(
                    university.minGpaForFutureYears,
                ),

            allowedFutureYears:
                String(
                    university.allowedFutureYears,
                ),

            requiredElectiveCredits:
                String(
                    university.requiredElectiveCredits,
                ),
        });

        setError('');

        setSuccess('');
    }

    if (loading) {
        return (
            <Box
                sx={{
                    minHeight: 420,

                    display: 'grid',

                    placeItems: 'center',
                }}
            >
                <Stack
                    spacing={1.5}
                    sx={{
                        alignItems:
                            'center',
                    }}
                >
                    <CircularProgress />

                    <Typography
                        sx={{
                            fontSize: 12,

                            color:
                                universityColors.textSecondary,
                        }}
                    >
                        جاري تحميل إعدادات
                        النظام...
                    </Typography>
                </Stack>
            </Box>
        );
    }

    const dirty = Boolean(university) && (
        form.nameAr !== university!.nameAr || form.nameEn !== university!.nameEn
        || form.minGpaForFutureYears !== String(university!.minGpaForFutureYears)
        || form.allowedFutureYears !== String(university!.allowedFutureYears)
        || form.requiredElectiveCredits !== String(university!.requiredElectiveCredits)
    );

    return (
        <Box dir={dir} sx={{ width: '100%' }}>
            <WelcomeBanner
                icon={<SettingsRoundedIcon />}
                title="إعدادات النظام"
                description="إدارة الإعدادات العامة للمنظومة وقواعد التسجيل الأكاديمي المعتمدة."
            />

            {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
            {success && <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>{success}</Alert>}

            {university && (
                <>
                    <SettingRow
                        icon={<AccountBalanceRoundedIcon />}
                        title="البيانات الأساسية للجامعة"
                        description="اسم الجامعة المعتمد داخل النظام"
                        summary={(
                            <>
                                <SettingValue label="الاسم بالعربية" value={form.nameAr} />
                                <SettingValue label="الاسم بالإنجليزية" value={form.nameEn} ltr />
                            </>
                        )}
                    >
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
                            <TextField label="اسم الجامعة بالعربية" value={form.nameAr} onChange={(event) => updateField('nameAr', event.target.value)} fullWidth />
                            <TextField label="اسم الجامعة بالإنجليزية" value={form.nameEn} onChange={(event) => updateField('nameEn', event.target.value)} fullWidth slotProps={{ htmlInput: { dir: 'ltr' } }} />
                        </Box>
                    </SettingRow>

                    <SettingRow
                        icon={<TuneRoundedIcon />}
                        title="قواعد التسجيل"
                        description="القيم التي يعتمد عليها نظام التسجيل الأكاديمي"
                        summary={(
                            <>
                                <SettingValue label="حد المعدل للمستويات المستقبلية" value={form.minGpaForFutureYears} />
                                <SettingValue label="المستويات المستقبلية المسموحة" value={form.allowedFutureYears} />
                                <SettingValue label="الساعات الاختيارية المطلوبة" value={form.requiredElectiveCredits} />
                            </>
                        )}
                    >
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
                            <TextField type="number" label="حد المعدل للمستويات المستقبلية" value={form.minGpaForFutureYears} onChange={(event) => updateField('minGpaForFutureYears', event.target.value)} helperText="القيمة الافتراضية المعتمدة حاليًا: 2" fullWidth slotProps={{ htmlInput: { min: 0, step: 0.01 } }} />
                            <TextField type="number" label="المستويات المستقبلية المسموحة" value={form.allowedFutureYears} onChange={(event) => updateField('allowedFutureYears', event.target.value)} helperText="عدد المستويات المستقبلية التي يسمح النظام بها" fullWidth slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                            <TextField type="number" label="الساعات الاختيارية المطلوبة" value={form.requiredElectiveCredits} onChange={(event) => updateField('requiredElectiveCredits', event.target.value)} helperText="إجمالي الساعات الاختيارية المطلوبة" fullWidth slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                        </Box>
                    </SettingRow>

                    <SettingRow
                        icon={<SecurityRoundedIcon />}
                        title="المستخدمون والصلاحيات"
                        description="أدوار المستخدمين وحالات الحسابات"
                        summary={<Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>تتم الإدارة من صفحة المستخدمين.</Typography>}
                    />

                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, mt: 2.5 }}>
                        <Button variant="contained" startIcon={saving ? <CircularProgress size={17} color="inherit" /> : <SaveRoundedIcon />} disabled={saving || !dirty} onClick={() => void handleSave()} sx={{ px: 3, borderRadius: '10px' }}>
                            {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
                        </Button>
                        <Button variant="outlined" startIcon={<RefreshRoundedIcon />} disabled={saving || !dirty} onClick={handleReset} sx={{ px: 3, borderRadius: '10px' }}>
                            إعادة ضبط القيم
                        </Button>
                        <Button variant="text" startIcon={<GroupsRoundedIcon />} onClick={() => navigate('/users')}>إدارة المستخدمين</Button>
                        <Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary, ms: 'auto' }}>
                            آخر تحديث: {new Date(university.updatedAt).toLocaleString(locale('ar'))}
                        </Typography>
                    </Stack>
                </>
            )}
        </Box>
    );
}
