import { tr } from './i18n';
import { dir, joinList, locale, tc } from '../../i18n';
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

    return tc('anUnexpectedErrorOccurred');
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
                        tr('thereIsNoUniversityRegisteredIn'),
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
                tr('theUniversityNameInArabicIs'),
            );

            return;
        }

        if (!nameEn) {
            setError(
                tr('theUniversityNameInEnglishIs'),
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
                tr('theGpaLimitMustBeZero'),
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
                tr('theNumberOfFutureLevelsMust'),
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
                tr('theRequiredElectiveHoursMustBe'),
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
                tr('theSystemSettingsWereSavedSuccessfully'),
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
                        {tr('loadingTheSystemSettings')}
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
                title={tr('systemSettings')}
                description={tr('manageTheGeneralSystemSettingsAnd')}
            />

            {error && <Alert severity="error" onClose={() => setError('')} sx={{ mb: 2 }}>{error}</Alert>}
            {success && <Alert severity="success" onClose={() => setSuccess('')} sx={{ mb: 2 }}>{success}</Alert>}

            {university && (
                <>
                    <SettingRow
                        icon={<AccountBalanceRoundedIcon />}
                        title={tr('basicUniversityDetails')}
                        description={tr('theUniversityNameUsedInThe')}
                        summary={(
                            <>
                                <SettingValue label={tr('nameInArabic')} value={form.nameAr} />
                                <SettingValue label={tr('nameInEnglish')} value={form.nameEn} ltr />
                            </>
                        )}
                    >
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
                            <TextField label={tr('universityNameInArabic')} value={form.nameAr} onChange={(event) => updateField('nameAr', event.target.value)} fullWidth />
                            <TextField label={tr('universityNameInEnglish')} value={form.nameEn} onChange={(event) => updateField('nameEn', event.target.value)} fullWidth slotProps={{ htmlInput: { dir: 'ltr' } }} />
                        </Box>
                    </SettingRow>

                    <SettingRow
                        icon={<TuneRoundedIcon />}
                        title={tr('registrationRules')}
                        description={tr('theValuesTheAcademicRegistrationSystem')}
                        summary={(
                            <>
                                <SettingValue label={tr('gpaLimitForFutureLevels')} value={form.minGpaForFutureYears} />
                                <SettingValue label={tr('futureLevelsAllowed')} value={form.allowedFutureYears} />
                                <SettingValue label={tr('requiredElectiveHours')} value={form.requiredElectiveCredits} />
                            </>
                        )}
                    >
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
                            <TextField type="number" label={tr('gpaLimitForFutureLevels')} value={form.minGpaForFutureYears} onChange={(event) => updateField('minGpaForFutureYears', event.target.value)} helperText={tr('currentDefaultValue2')} fullWidth slotProps={{ htmlInput: { min: 0, step: 0.01 } }} />
                            <TextField type="number" label={tr('futureLevelsAllowed')} value={form.allowedFutureYears} onChange={(event) => updateField('allowedFutureYears', event.target.value)} helperText={tr('numberOfFutureLevelsTheSystem')} fullWidth slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                            <TextField type="number" label={tr('requiredElectiveHours')} value={form.requiredElectiveCredits} onChange={(event) => updateField('requiredElectiveCredits', event.target.value)} helperText={tr('totalRequiredElectiveHours')} fullWidth slotProps={{ htmlInput: { min: 0, step: 1 } }} />
                        </Box>
                    </SettingRow>

                    <SettingRow
                        icon={<SecurityRoundedIcon />}
                        title={tr('usersAndPermissions')}
                        description={tr('userRolesAndAccountStatuses')}
                        summary={<Typography sx={{ fontSize: 12.5, color: universityColors.textSecondary }}>{tr('managedFromTheUsersPage')}</Typography>}
                    />

                    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, mt: 2.5 }}>
                        <Button variant="contained" startIcon={saving ? <CircularProgress size={17} color="inherit" /> : <SaveRoundedIcon />} disabled={saving || !dirty} onClick={() => void handleSave()} sx={{ px: 3, borderRadius: '10px' }}>
                            {saving ? tr('saving') : tr('saveTheChanges2')}
                        </Button>
                        <Button variant="outlined" startIcon={<RefreshRoundedIcon />} disabled={saving || !dirty} onClick={handleReset} sx={{ px: 3, borderRadius: '10px' }}>
                            {tr('resetTheValues')}
                        </Button>
                        <Button variant="text" startIcon={<GroupsRoundedIcon />} onClick={() => navigate('/users')}>{tr('manageUsers')}</Button>
                        <Typography sx={{ fontSize: 11.5, color: universityColors.textSecondary, ms: 'auto' }}>
                            {tr('lastUpdated2', { v0: new Date(university.updatedAt).toLocaleString(locale('ar')) })}
                        </Typography>
                    </Stack>
                </>
            )}
        </Box>
    );
}
