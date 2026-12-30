import { joinList, locale } from '../../i18n';
import { PageHeader, StatRow, StatTile } from '../../components/dashboard/DashboardKit';
import UsersListView from './UsersListView';
import DeleteUsersDialog from './DeleteUsersDialog';
import { roleLabel, statusLabel, studentName } from './usersLabels';
import StudentFormDialog from './StudentFormDialog';
import Alert from '../../components/FeedbackAlert';
import {
    Box,
    Button,
    Card,
    CardContent,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    InputAdornment,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    TextField,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    Typography,
    Checkbox,
    ListItemText,
    ToggleButton,
    ToggleButtonGroup,
} from '@mui/material';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import TableRowsRoundedIcon from '@mui/icons-material/TableRowsRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import HowToRegRoundedIcon from '@mui/icons-material/HowToRegRounded';
import PersonOffRoundedIcon from '@mui/icons-material/PersonOffRounded';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';

import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import ManageAccountsRoundedIcon from '@mui/icons-material/ManageAccountsRounded';

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
    type FormEvent,
} from 'react';

import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { getPrograms, getColleges, type Program, type College } from '../../api/academicStructure';
import { getAdvisorPrograms, setAdvisorPrograms, getAdvisorColleges, setAdvisorColleges } from '../../api/advisors';
import { getAuditLogsForEntity, type AuditLogEntry } from '../../api/auditLogs';
import { ScopePicker, type ScopeValue } from '../access/accessParts';
import { accessApi, type UserProfile } from '../../api/access';

import {
    createStaffUser,
    getRoles,
    getUsers,
    updateUserName,
    updateUserRole,
    updateUserStatus,
    getSignupAttempts,
    resetStudentSignup,
    type Role,
    type RoleCode,
    type StaffAccountType,
    ACCOUNT_TYPES,
    type SystemUser,
    type UserStatus,
} from '../../api/users';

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

    if (error instanceof Error) {
        return error.message;
    }

    return 'حدث خطأ غير متوقع.';
}




// أقصى عدد حسابات تُحذف في المرة (كحد الخادم).
const MAX_DELETE = 100;
const WHOLE_UNIVERSITY: ScopeValue = { scopeType: 'UNIVERSITY', scopeId: '' };
// رئيس القسم والعميد: نطاقهما الطبيعي قسم أو كلية، حتى لا يعتمدا علامات كل الجامعة بالخطأ.
const defaultScopeOf = (code?: string): ScopeValue['scopeType'] => (code === 'DEPARTMENT_HEAD' ? 'DEPARTMENT' : code === 'DEAN' ? 'COLLEGE' : 'UNIVERSITY');

export default function UsersPage() {
    const navigate = useNavigate();
    const isSystemAdmin = (() => { try { return JSON.parse(localStorage.getItem('auth_user') ?? '{}')?.role === 'SYSTEM_ADMIN'; } catch { return false; } })();
    // حسابات مدير النظام الأعلى يديرها مدير النظام الأعلى فقط.
    const isSuperAdmin = (() => { try { return JSON.parse(localStorage.getItem('auth_user') ?? '{}')?.accountType === 'SUPER_ADMIN'; } catch { return false; } })();
    const [users, setUsers] =
        useState<SystemUser[]>([]);

    const [roles, setRoles] =
        useState<Role[]>([]);
    const accountTypeChoices = roles.filter((r) => ACCOUNT_TYPES.includes(r.code) && (isSuperAdmin || r.code !== 'SUPER_ADMIN'));

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);

    const [error, setError] =
        useState('');

    const [success, setSuccess] =
        useState('');
    // حذف الحسابات غير المرتبطة: من قائمة الحساب، أو بتحديد عدة حسابات معاً.
    const [canDelete, setCanDelete] = useState(isSystemAdmin);
    const [picked, setPicked] = useState<Set<string> | null>(null);
    const [deleting, setDeleting] = useState<SystemUser[] | null>(null);
    useEffect(() => {
        if (isSystemAdmin) return;
        accessApi.me().then((p) => setCanDelete(p.effective.some((e) => e.key === 'users.accounts.delete' && !e.denied))).catch(() => undefined);
    }, [isSystemAdmin]);
    const togglePick = (id: string) => setPicked((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
    const [attemptDialogOpen, setAttemptDialogOpen] = useState(false);
    const [createStaffDialogOpen, setCreateStaffDialogOpen] = useState(false);
    const [staffName, setStaffName] = useState('');
    const [staffUsername, setStaffUsername] = useState('');
    const [staffPassword, setStaffPassword] = useState('');
    const [staffJobRoleId, setStaffJobRoleId] = useState('');
    const [jobRoleOptions, setJobRoleOptions] = useState<Array<{ id: string; code: string; nameAr: string }>>([]);
    const [staffScope, setStaffScope] = useState<ScopeValue>(WHOLE_UNIVERSITY);
    const [staffRole, setStaffRole] = useState<StaffAccountType | 'STUDENT'>('EMPLOYEE');
    // «طالب»: حسابه يُبنى من بيانات الطالب (رقم جامعي، كلية، برنامج...)، فيُفتح نموذج الطالب الكامل.
    const [studentFormOpen, setStudentFormOpen] = useState(false);
    const canAddStudent = (() => { try { const u = JSON.parse(localStorage.getItem('auth_user') ?? '{}'); return ['SYSTEM_ADMIN', 'REGISTRAR'].some((r) => (u?.roles ?? [u?.role]).includes(r)); } catch { return false; } })();
    const [signupAttempts, setSignupAttempts] = useState<{ failedCount: number; attempts: Array<{ id: string; succeeded: boolean; createdAt: string }> } | null>(null);
    const [scopeDialogOpen, setScopeDialogOpen] = useState(false);
    const [scopeAdvisor, setScopeAdvisor] = useState<SystemUser | null>(null);
    const [programs, setPrograms] = useState<Program[]>([]);
    const [selectedProgramIds, setSelectedProgramIds] = useState<string[]>([]);
    const [colleges, setColleges] = useState<College[]>([]);
    const [selectedCollegeIds, setSelectedCollegeIds] = useState<string[]>([]);
    const [historyDialogOpen, setHistoryDialogOpen] = useState(false);
    const [historyEntries, setHistoryEntries] = useState<AuditLogEntry[]>([]);
    const [accountName, setAccountName] = useState('');
    const [historyUser, setHistoryUser] = useState<SystemUser | null>(null);

    const [search, setSearch] =
        useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(10);
    const [view, setView] = useState<'cards' | 'table'>(() => { try { return localStorage.getItem('users_view') === 'table' ? 'table' : 'cards'; } catch { return 'cards'; } });
    const changeView = (next: 'cards' | 'table') => { setView(next); try { localStorage.setItem('users_view', next); } catch { /* التخزين المحلي غير متاح */ } };

    const [
        statusFilter,
        setStatusFilter,
    ] = useState('');

    const [
        roleFilter,
        setRoleFilter,
    ] = useState('');

    const [
        selectedUser,
        setSelectedUser,
    ] =
        useState<SystemUser | null>(
            null,
        );

    const [
        dialogOpen,
        setDialogOpen,
    ] = useState(false);

    const [
        selectedStatus,
        setSelectedStatus,
    ] =
        useState<UserStatus>('ACTIVE');

    const [
        selectedRole,
        setSelectedRole,
    ] =
        useState<RoleCode>('STUDENT');

    const loadData =
        useCallback(async () => {
            try {
                setLoading(true);

                setError('');

                const [
                    usersData,
                    rolesData,
                ] = await Promise.all([
                    getUsers(),
                    getRoles(),
                ]);

                setUsers(usersData);

                setRoles(rolesData);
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

    async function openAttemptLog() {
        try {
            setSignupAttempts(await getSignupAttempts());
            setAttemptDialogOpen(true);
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        }
    }

    async function openAdvisorScopes(user: SystemUser) {
        try {
            setError('');
            setSaving(true);
            const [programData, collegeData, assignments, collegeAssignments] = await Promise.all([
                getPrograms(),
                getColleges(),
                getAdvisorPrograms(user.id),
                getAdvisorColleges(user.id),
            ]);
            setPrograms(programData);
            setColleges(collegeData);
            setSelectedProgramIds(assignments.map((item) => item.id));
            setSelectedCollegeIds(collegeAssignments.map((item) => item.id));
            setScopeAdvisor(user);
            setScopeDialogOpen(true);
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        } finally {
            setSaving(false);
        }
    }

    async function saveAdvisorScopes() {
        if (!scopeAdvisor) return;
        try {
            setSaving(true);
            setError('');
            await Promise.all([
                setAdvisorPrograms(scopeAdvisor.id, selectedProgramIds),
                setAdvisorColleges(scopeAdvisor.id, selectedCollegeIds),
            ]);
            setScopeDialogOpen(false);
            setSuccess(`تم حفظ التعيين للمسؤول ${scopeAdvisor.displayName ?? scopeAdvisor.username ?? ''}.`);
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        } finally {
            setSaving(false);
        }
    }

    async function openAssignmentHistory(user: SystemUser) {
        try {
            setError('');
            const entries = await getAuditLogsForEntity('User', user.id);
            setHistoryEntries(entries);
            setHistoryUser(user);
            setHistoryDialogOpen(true);
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        }
    }

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const filteredUsers =
        useMemo(() => {
            const normalized =
                search
                    .trim()
                    .toLowerCase();

            return users.filter(
                (user) => {
                    if (
                        statusFilter &&
                        user.status !==
                        statusFilter
                    ) {
                        return false;
                    }

                    if (
                        roleFilter &&
                        user.role.code !==
                        roleFilter
                    ) {
                        return false;
                    }

                    if (fromDate && new Date(user.createdAt) < new Date(fromDate)) return false;
                    if (toDate && new Date(user.createdAt) > new Date(`${toDate}T23:59:59`)) return false;

                    if (!normalized) {
                        return true;
                    }

                    const name =
                        studentName(user) ?? user.displayName ?? user.username;

                    return [
                        user.email,
                        user.username,
                        user.displayName,
                        user.student
                            ?.universityId,
                        name,
                    ].some(
                        (value) =>
                            value
                                ?.toLowerCase()
                                .includes(
                                    normalized,
                                ),
                    );
                },
            );
        }, [
            users,
            search,
            statusFilter,
            roleFilter,
            fromDate,
            toDate,
        ]);

    // الأدوار الوظيفية (رئيس قسم، عميد، موظف امتحانات...) منفصلة عن دور الدخول الأساسي، فنعرضها هنا للاطلاع وللانتقال لإدارتها.
    const [jobRoles, setJobRoles] = useState<{ userId: string; items: UserProfile['assignments'] | null }>({ userId: '', items: null });

    // تصدير المستخدمين المعروضين (بعد التصفية) إلى CSV يفتحه Excel.
    function exportUsers() {
        const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
        const header = ['الاسم', 'البريد', 'الدور', 'الحالة', 'آخر دخول', 'تاريخ الإنشاء'];
        const lines = filteredUsers.map((u) => [studentName(u) ?? u.displayName ?? u.username ?? '', u.email, roleLabel(u.role.code), statusLabel(u.status), u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString(locale('ar')) : '', new Date(u.createdAt).toLocaleString(locale('ar'))].map((v) => esc(String(v))).join(','));
        const blob = new Blob([`${String.fromCharCode(0xfeff)}${[header.map(esc).join(','), ...lines].join('\n')}`], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'users.csv';
        a.click();
        URL.revokeObjectURL(a.href);
    }

    function openUser(
        user: SystemUser,
    ) {
        setSelectedUser(user);
        setJobRoles({ userId: user.id, items: null });
        accessApi.profile(user.id).then((profile) => setJobRoles({ userId: user.id, items: profile.assignments.filter((a) => a.active) })).catch(() => setJobRoles({ userId: user.id, items: [] }));

        setAccountName(user.displayName ?? '');
        setSelectedStatus(
            user.status,
        );

        setSelectedRole(
            user.role.code,
        );

        setError('');

        setDialogOpen(true);
    }

    async function saveChanges() {
        if (!selectedUser) {
            return;
        }

        try {
            setSaving(true);

            setError('');

            setSuccess('');

            if (!selectedUser.student && accountName.trim() !== (selectedUser.displayName ?? '')) await updateUserName(selectedUser.id, accountName);

            if (
                selectedStatus !==
                selectedUser.status
            ) {
                await updateUserStatus(
                    selectedUser.id,
                    selectedStatus,
                );
            }

            if (
                selectedRole !==
                selectedUser.role.code
            ) {
                await updateUserRole(
                    selectedUser.id,
                    selectedRole,
                );
            }

            setDialogOpen(false);

            setSuccess(
                'تم تحديث المستخدم بنجاح.',
            );

            await loadData();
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

    async function resetPendingSignup() {
        if (!selectedUser || selectedUser.status !== 'PENDING_VERIFICATION') return;
        if (!window.confirm('سيُفصل الحساب المعلّق عن سجل الطالب ويُعطَّل، ويمكن للطالب إرسال طلب جديد. هل تريد المتابعة؟')) return;
        try {
            setSaving(true);
            await resetStudentSignup(selectedUser.id);
            setDialogOpen(false);
            setSuccess('تمت إعادة طلب التسجيل، ويمكن للطالب المحاولة من جديد.');
            await loadData();
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        } finally {
            setSaving(false);
        }
    }

    useEffect(() => {
        if (!createStaffDialogOpen) return;
        // الأدوار الوظيفية فقط (أنواع الحسابات تُختار من «نوع الحساب»).
        accessApi.roles({ status: 'active' }).then((rows) => setJobRoleOptions(rows.filter((r) => r.isActive && !(r.isSystem && ACCOUNT_TYPES.includes(r.code as RoleCode))).map((r) => ({ id: r.id, code: r.code, nameAr: r.nameAr })))).catch(() => setJobRoleOptions([]));
    }, [createStaffDialogOpen]);

    async function submitStaffAccount(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        try {
            setSaving(true);
            setError('');
            setSuccess('');
            const created = await createStaffUser({
                displayName: staffName.trim(),
                username: staffUsername.trim(),
                password: staffPassword,
                roleCode: staffRole as StaffAccountType,
            });
            let jobRoleNote = '';
            if (staffJobRoleId) {
                try { await accessApi.assign({ userId: created.id, jobRoleId: staffJobRoleId, scopeType: staffScope.scopeType, scopeId: staffScope.scopeId || undefined }); }
                catch { jobRoleNote = ' تعذّر إسناد الدور الوظيفي، أسنده من «إدارة الأدوار».'; }
            }
            setStaffJobRoleId('');
            setStaffScope(WHOLE_UNIVERSITY);
            setCreateStaffDialogOpen(false);
            setStaffName('');
            setStaffUsername('');
            setStaffPassword('');
            setSuccess(`تم إنشاء حساب ${roleLabel(staffRole)} بنجاح. سلّم الموظف اسم الدخول وكلمة المرور التي أدخلتها مباشرة.${jobRoleNote}`);
            await loadData();
        } catch (requestError) {
            setError(getErrorMessage(requestError));
        } finally {
            setSaving(false);
        }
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
                    spacing={2}
                    sx={{
                        alignItems: 'center',
                    }}
                >
                    <CircularProgress />

                    <Typography
                        color="text.secondary"
                    >
                        جاري تحميل المستخدمين...
                    </Typography>
                </Stack>
            </Box>
        );
    }

    return (
        <Box>
            <PageHeader icon={<ManageAccountsRoundedIcon />} tone="gold">
              <Box>
                <Typography variant="h4" sx={{ fontSize: { xs: 25, md: 30 }, mb: 0.7 }}>المستخدمون والصلاحيات</Typography>
                <Typography color="text.secondary" sx={{ fontSize: 14 }}>إدارة حسابات النظام والأدوار وحالات الحسابات.</Typography>
              </Box>
            </PageHeader>

            <StatRow>
                <StatTile label="إجمالي المستخدمين" value={users.length} icon={<GroupsRoundedIcon />} tone="blue" />
                <StatTile label="مستخدمون نشطون" value={users.filter((u) => u.status === 'ACTIVE').length} icon={<HowToRegRoundedIcon />} tone="green" />
                <StatTile label="مستخدمون غير نشطين" value={users.filter((u) => u.status !== 'ACTIVE').length} icon={<PersonOffRoundedIcon />} tone="red" />
                <StatTile label="أنواع الحسابات" value={accountTypeChoices.length} icon={<VerifiedUserRoundedIcon />} tone="gold" />
            </StatRow>

            {error && (
                <Alert
                    severity="error"
                    onClose={() =>
                        setError('')
                    }
                    sx={{ mb: 2 }}
                >
                    {error}
                </Alert>
            )}

            {success && (
                <Alert
                    severity="success"
                    onClose={() =>
                        setSuccess('')
                    }
                    sx={{ mb: 2 }}
                >
                    {success}
                </Alert>
            )}

            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', p: 1.5, mb: 1.5, borderRadius: '16px', bgcolor: '#fff', border: '1px solid', borderColor: 'divider' }}>
                <TextField
                    size="small" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }}
                    placeholder="ابحث بالاسم أو البريد الإلكتروني أو الرقم الجامعي..." sx={{ flex: '1 1 280px', minWidth: 240 }}
                    slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon /></InputAdornment> } }}
                />
                <Button variant="outlined" startIcon={<FileDownloadRoundedIcon />} onClick={exportUsers} disabled={!filteredUsers.length}>تصدير البيانات</Button>
                {!isSuperAdmin && <Button variant="outlined" startIcon={<UploadFileRoundedIcon />} onClick={() => navigate('/students')}>استيراد من ملف</Button>}
                <Button variant="outlined" onClick={() => void openAttemptLog()}>محاولات إنشاء الحساب</Button>
                <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setCreateStaffDialogOpen(true)}>إضافة مستخدم</Button>
            </Box>

            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
                <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, next: 'cards' | 'table' | null) => { if (next) changeView(next); }} aria-label="طريقة العرض">
                    <ToggleButton value="cards" aria-label="بطاقات"><GridViewRoundedIcon fontSize="small" />&nbsp;بطاقات</ToggleButton>
                    <ToggleButton value="table" aria-label="جدول"><TableRowsRoundedIcon fontSize="small" />&nbsp;جدول</ToggleButton>
                </ToggleButtonGroup>
                <FormControl size="small" sx={{ minWidth: 170 }}>
                    <Select value={statusFilter} displayEmpty onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}>
                        <MenuItem value="">جميع الحالات</MenuItem>
                        <MenuItem value="ACTIVE">نشط</MenuItem>
                        <MenuItem value="PENDING_VERIFICATION">بانتظار التفعيل</MenuItem>
                        <MenuItem value="SUSPENDED">موقوف</MenuItem>
                        <MenuItem value="LOCKED">مقفل</MenuItem>
                        <MenuItem value="DISABLED">معطل</MenuItem>
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 190 }}>
                    <Select value={roleFilter} displayEmpty onChange={(event) => { setRoleFilter(event.target.value); setPage(0); }}>
                        <MenuItem value="">جميع أنواع الحسابات</MenuItem>
                        {accountTypeChoices.map((role) => <MenuItem key={role.id} value={role.code}>{roleLabel(role.code)}</MenuItem>)}
                    </Select>
                </FormControl>
                <TextField size="small" type="date" label="أُنشئ من" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPage(0); }} slotProps={{ inputLabel: { shrink: true } }} />
                <TextField size="small" type="date" label="إلى" value={toDate} onChange={(e) => { setToDate(e.target.value); setPage(0); }} slotProps={{ inputLabel: { shrink: true } }} />
                {canDelete && !picked && <Button color="error" startIcon={<DeleteOutlineRoundedIcon />} onClick={() => setPicked(new Set())}>تحديد للحذف</Button>}
                <Chip label={`${filteredUsers.length} مستخدم`} sx={{ marginInlineStart: 'auto' }} />
            </Box>

            {picked && (
                <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap', alignItems: 'center', p: 1.5, mb: 2, borderRadius: '14px', bgcolor: '#FFF5F5', border: '1px solid', borderColor: 'error.light' }}>
                    <Typography sx={{ fontWeight: 700, flex: '1 1 260px', fontSize: 14 }}>حدّد الحسابات ثم اضغط حذف. يُحذف غير المرتبط فقط، ويظهر لك سبب بقاء غيره.</Typography>
                    <Button size="small" onClick={() => setPicked(new Set(filteredUsers.slice(0, MAX_DELETE).map((u) => u.id)))}>{filteredUsers.length > MAX_DELETE ? `تحديد أول ${MAX_DELETE}` : `تحديد كل المعروضين (${filteredUsers.length})`}</Button>
                    <Button size="small" color="error" variant="contained" disabled={!picked.size || picked.size > MAX_DELETE} onClick={() => setDeleting(users.filter((u) => picked.has(u.id)))}>{`حذف المحدد (${picked.size})`}</Button>
                    <Button size="small" onClick={() => setPicked(null)}>إلغاء</Button>
                </Box>
            )}

            {deleting && <DeleteUsersDialog users={deleting} onClose={() => setDeleting(null)} onDone={(message) => { setDeleting(null); setPicked(null); setSuccess(message); void loadData(); }} />}

            {filteredUsers.length === 0 ? (
                <Card>
                    <CardContent>
                        <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
                            <Box>
                                <ManageAccountsRoundedIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
                                <Typography variant="h6">لا توجد حسابات مطابقة</Typography>
                            </Box>
                        </Box>
                    </CardContent>
                </Card>
            ) : (
                <UsersListView
                    users={filteredUsers} view={view} page={page} pageSize={pageSize} onPage={setPage} onPageSize={(n) => { setPageSize(n); setPage(0); }}
                    actions={{
                        onDetails: openUser,
                        onRoles: isSystemAdmin ? (user) => navigate(`/access/users/${user.id}`) : undefined,
                        onScopes: (user) => void openAdvisorScopes(user),
                        onHistory: (user) => void openAssignmentHistory(user),
                        onDelete: canDelete ? (user) => setDeleting([user]) : undefined,
                    }}
                    selection={picked && { ids: picked, toggle: togglePick }}
                />
            )}

            <Dialog
                open={createStaffDialogOpen}
                onClose={() => !saving && setCreateStaffDialogOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle>إنشاء حساب</DialogTitle>
                <DialogContent dividers>
                    <Stack component="form" id="create-staff-account" onSubmit={(event) => void submitStaffAccount(event)} spacing={2} sx={{ pt: 1 }}>
                        <FormControl fullWidth>
                            <InputLabel id="staff-type-label">نوع الحساب</InputLabel>
                            <Select labelId="staff-type-label" label="نوع الحساب" value={staffRole} onChange={(event) => setStaffRole(event.target.value as StaffAccountType | 'STUDENT')}>
                                {isSuperAdmin && <MenuItem value="SUPER_ADMIN">مدير النظام الأعلى</MenuItem>}
                                <MenuItem value="SYSTEM_ADMIN">مدير النظام</MenuItem>
                                <MenuItem value="SYSTEM_SUPERVISOR">مشرف النظام</MenuItem>
                                <MenuItem value="EMPLOYEE">موظف</MenuItem>
                                {canAddStudent && <MenuItem value="STUDENT">طالب</MenuItem>}
                                <MenuItem value="FACULTY_STAFF">عضو هيئة تدريسية</MenuItem>
                            </Select>
                        </FormControl>
                        {staffRole === 'STUDENT' ? (
                            <Alert severity="info">حساب الطالب يُنشأ من بياناته الأكاديمية (الرقم الجامعي، الكلية، البرنامج...). اضغط «متابعة» لإدخال بيانات الطالب، ثم يفعّل الطالب حسابه بنفسه من بوابة الطلاب برقمه الجامعي.</Alert>
                        ) : (
                            <>
                        <TextField label="اسم الموظف" value={staffName} onChange={(event) => setStaffName(event.target.value)} required slotProps={{ htmlInput: { maxLength: 100 } }} />
                        <TextField label="اسم الدخول" value={staffUsername} onChange={(event) => setStaffUsername(event.target.value)} required slotProps={{ htmlInput: { minLength: 3, maxLength: 40, pattern: '[A-Za-z0-9._-]+' } }} helperText="3 خانات على الأقل: أحرف لاتينية أو أرقام أو . _ -" />
                        <TextField label="كلمة مرور الحساب" type="password" value={staffPassword} onChange={(event) => setStaffPassword(event.target.value)} required slotProps={{ htmlInput: { minLength: 12, maxLength: 128 } }} helperText="12 خانة على الأقل. سلّمها للموظف مباشرة وبطريقة آمنة." />
                        {jobRoleOptions.length > 0 && (
                            <FormControl fullWidth>
                                <InputLabel id="staff-job-label">الدور الوظيفي (اختياري)</InputLabel>
                                <Select labelId="staff-job-label" label="الدور الوظيفي (اختياري)" value={staffJobRoleId} onChange={(event) => { const role = jobRoleOptions.find((r) => r.id === event.target.value); setStaffJobRoleId(event.target.value); setStaffScope({ scopeType: defaultScopeOf(role?.code), scopeId: '' }); }}>
                                    <MenuItem value="">بدون</MenuItem>
                                    {jobRoleOptions.map((r) => <MenuItem key={r.id} value={r.id}>{r.nameAr}</MenuItem>)}
                                </Select>
                                <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>عمل الموظف يتحدد بدوره الوظيفي (مسجّل، مرشد أكاديمي، مالية...). يمكن تعديله أو إضافة غيره لاحقًا من «الأدوار والصلاحيات».</Typography>
                            </FormControl>
                        )}
                        {staffJobRoleId && (
                            <Box>
                                <ScopePicker value={staffScope} onChange={setStaffScope} />
                                <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }}>النطاق يحدد أين تعمل صلاحيات الدور. رئيس القسم يُحدَّد له قسمه، والعميد كليته؛ «الجامعة» تعني كل الكليات.</Typography>
                            </Box>
                        )}
                            </>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button disabled={saving} onClick={() => setCreateStaffDialogOpen(false)}>إلغاء</Button>
                    {staffRole === 'STUDENT' ? (
                        <Button variant="contained" onClick={() => { setCreateStaffDialogOpen(false); setStudentFormOpen(true); }}>متابعة</Button>
                    ) : (
                        <Button type="submit" form="create-staff-account" variant="contained" disabled={saving || staffName.trim().length < 2 || staffUsername.trim().length < 3 || staffPassword.length < 12 || Boolean(staffJobRoleId && staffScope.scopeType !== 'UNIVERSITY' && !staffScope.scopeId)}>
                            {saving ? <CircularProgress size={20} /> : 'إنشاء الحساب'}
                        </Button>
                    )}
                </DialogActions>
            </Dialog>

            {canAddStudent && <StudentFormDialog open={studentFormOpen} student={null}
                onClose={() => setStudentFormOpen(false)}
                onSaved={() => { setStudentFormOpen(false); setStaffRole('EMPLOYEE'); setSuccess('تمت إضافة الطالب. يفعّل حسابه بنفسه من بوابة الطلاب برقمه الجامعي، ويظهر هنا بعد التفعيل.'); void loadData(); }} />}

            <Dialog
                open={dialogOpen}
                onClose={() =>
                    !saving &&
                    setDialogOpen(false)
                }
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle>
                    إدارة المستخدم
                </DialogTitle>

                <DialogContent dividers>
                    {selectedUser && (
                        <Stack spacing={3}>
                            <Box>
                                <Typography
                                    variant="h6"
                                    sx={{
                                        fontWeight: 700,
                                    }}
                                >
                                    {studentName(
                                        selectedUser,
                                    ) ??
                                        selectedUser.student?.universityId ?? selectedUser.displayName ?? selectedUser.username ?? selectedUser.email}
                                </Typography>

                                <Typography
                                    color="text.secondary"
                                    sx={{
                                        fontSize: 13,
                                    }}
                                >
                                    {
                                        selectedUser.student?.universityId ?? selectedUser.username ?? selectedUser.email
                                    }
                                </Typography>

                                {selectedUser.student && (
                                    <Typography
                                        color="text.secondary"
                                        sx={{
                                            fontSize: 12,

                                            mt: 0.5,
                                        }}
                                    >
                                        الرقم الجامعي:{' '}
                                        {
                                            selectedUser
                                                .student
                                                .universityId
                                        }
                                    </Typography>
                                )}
                                <Typography color="text.secondary" sx={{ fontSize: 12, mt: 1 }}>
                                    تاريخ إنشاء الحساب: {new Date(selectedUser.createdAt).toLocaleString(locale('ar'))}
                                </Typography>
                                <Typography color="text.secondary" sx={{ fontSize: 12, mt: 0.5 }}>
                                    آخر دخول: {selectedUser.lastLoginAt ? new Date(selectedUser.lastLoginAt).toLocaleString(locale('ar')) : 'لم يسجل دخولًا بعد'}
                                </Typography>
                            </Box>

                            {!selectedUser.student && <TextField label="الاسم الكامل" value={accountName} onChange={(event) => setAccountName(event.target.value)} fullWidth slotProps={{ htmlInput: { maxLength: 100 } }} helperText="هكذا يظهر صاحب الحساب في الطلبات والتقارير." />}

                            <FormControl fullWidth>
                                <InputLabel>
                                    نوع الحساب
                                </InputLabel>

                                <Select
                                    label="نوع الحساب"
                                    value={
                                        selectedRole
                                    }
                                    onChange={(event) =>
                                        setSelectedRole(
                                            event.target
                                                .value as RoleCode,
                                        )
                                    }
                                >
                                    {roles.filter((role) => ACCOUNT_TYPES.includes(role.code) && (isSuperAdmin || role.code !== 'SUPER_ADMIN' || role.code === selectedUser.role.code) && (role.code !== 'STUDENT' || Boolean(selectedUser.student))).map(
                                        (role) => (
                                            <MenuItem
                                                key={role.id}
                                                value={
                                                    role.code
                                                }
                                            >
                                                {roleLabel(
                                                    role.code,
                                                )}
                                            </MenuItem>
                                        ),
                                    )}
                                </Select>
                            </FormControl>

                            <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                                <Typography sx={{ fontWeight: 700, fontSize: 14, mb: 0.5 }}>الأدوار الوظيفية</Typography>
                                <Typography color="text.secondary" sx={{ fontSize: 12, mb: 1 }}>
                                    «نوع الحساب» أعلاه أساسي (موظف، عضو هيئة تدريسية...). الأدوار الوظيفية (مسجّل، مرشد أكاديمي، رئيس قسم، عميد...) تُسند بنطاق وفترة من صفحة الأدوار والصلاحيات، ويمكن أن يجمع المستخدم أكثر من دور.
                                </Typography>
                                {jobRoles.userId === selectedUser.id && jobRoles.items === null && <Typography sx={{ fontSize: 13 }}>جارٍ التحميل...</Typography>}
                                {jobRoles.userId === selectedUser.id && jobRoles.items?.length === 0 && <Typography color="text.secondary" sx={{ fontSize: 13 }}>لا أدوار وظيفية مُسندة.</Typography>}
                                <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
                                    {jobRoles.userId === selectedUser.id && jobRoles.items?.map((a) => <Chip key={a.id} size="small" label={`${a.roleName} · ${a.scopeLabel}`} />)}
                                </Stack>
                                <Button size="small" sx={{ mt: 1 }} onClick={() => navigate(`/access/users/${selectedUser.id}`)}>إدارة الأدوار الوظيفية</Button>
                            </Box>

                            <FormControl fullWidth>
                                <InputLabel>
                                    حالة الحساب
                                </InputLabel>

                                <Select
                                    label="حالة الحساب"
                                    value={
                                        selectedStatus
                                    }
                                    onChange={(event) =>
                                        setSelectedStatus(
                                            event.target
                                                .value as UserStatus,
                                        )
                                    }
                                >
                                    <MenuItem value="ACTIVE">
                                        نشط
                                    </MenuItem>

                                    <MenuItem value="PENDING_VERIFICATION">
                                        بانتظار التفعيل
                                    </MenuItem>

                                    <MenuItem value="SUSPENDED">
                                        موقوف
                                    </MenuItem>

                                    <MenuItem value="LOCKED">
                                        مقفل
                                    </MenuItem>

                                    <MenuItem value="DISABLED">
                                        معطل
                                    </MenuItem>
                                </Select>
                            </FormControl>

                            {selectedRole ===
                                'STUDENT' &&
                                !selectedUser.student && (
                                    <Alert severity="warning">
                                        لا يوجد ملف طالب
                                        مرتبط بهذا الحساب؛
                                        لذلك لن يسمح
                                        الـBackend بتحويله إلى
                                        دور طالب.
                                    </Alert>
                                )}
                        </Stack>
                    )}
                </DialogContent>

                <DialogActions>
                    {selectedUser?.status === 'PENDING_VERIFICATION' && <Button color="error" disabled={saving} onClick={() => void resetPendingSignup()}>إعادة طلب التسجيل</Button>}
                    <Button
                        disabled={saving}
                        onClick={() =>
                            setDialogOpen(false)
                        }
                    >
                        إلغاء
                    </Button>

                    <Button
                        variant="contained"
                        disabled={saving}
                        onClick={() =>
                            void saveChanges()
                        }
                    >
                        {saving
                            ? 'جاري الحفظ...'
                            : 'حفظ التغييرات'}
                    </Button>
                </DialogActions>
            </Dialog>
            <Dialog open={historyDialogOpen} onClose={() => setHistoryDialogOpen(false)} fullWidth maxWidth="sm">
                <DialogTitle>سجل تعيين الصلاحيات{historyUser ? ` — ${historyUser.displayName ?? historyUser.username ?? ''}` : ''}</DialogTitle>
                <DialogContent dividers>
                    {historyEntries.length === 0 ? (
                        <Alert severity="info">لا يوجد سجل تعديلات لهذا المسؤول حتى الآن.</Alert>
                    ) : (
                        <Table size="small">
                            <TableHead><TableRow><TableCell>الوقت</TableCell><TableCell>التفاصيل</TableCell></TableRow></TableHead>
                            <TableBody>
                                {historyEntries.map((entry) => (
                                    <TableRow key={entry.id}>
                                        <TableCell>{new Date(entry.createdAt).toLocaleString(locale('ar'))}</TableCell>
                                        <TableCell>{entry.details}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setHistoryDialogOpen(false)}>إغلاق</Button>
                </DialogActions>
            </Dialog>
            <Dialog open={attemptDialogOpen} onClose={() => setAttemptDialogOpen(false)} fullWidth maxWidth="sm">
                <DialogTitle>محاولات إنشاء حسابات الطلاب</DialogTitle>
                <DialogContent dividers>
                    {signupAttempts && <>
                        <Alert severity="info" sx={{ mb: 2 }}>عدد المحاولات غير المطابقة خلال آخر 24 ساعة: {signupAttempts.failedCount}. لا تُعرض بيانات الطالب أو عنوان IP في هذه القائمة.</Alert>
                        <Table size="small">
                            <TableHead><TableRow><TableCell>الوقت</TableCell><TableCell>النتيجة</TableCell></TableRow></TableHead>
                            <TableBody>{signupAttempts.attempts.map((attempt) => <TableRow key={attempt.id}><TableCell>{new Date(attempt.createdAt).toLocaleString(locale('ar'))}</TableCell><TableCell>{attempt.succeeded ? 'مطابقة' : 'غير مطابقة'}</TableCell></TableRow>)}</TableBody>
                        </Table>
                    </>}
                </DialogContent>
                <DialogActions><Button onClick={() => setAttemptDialogOpen(false)}>إغلاق</Button></DialogActions>
            </Dialog>
            <Dialog open={scopeDialogOpen} onClose={() => !saving && setScopeDialogOpen(false)} fullWidth maxWidth="md">
                <DialogTitle>اختصاصات المسؤول</DialogTitle>
                <DialogContent dividers>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        <Alert severity="info">اختر الكليات أو الاختصاصات التي يتولاها هذا المسؤول. تعيين كلية كاملة يشمل تلقائيًا كل أقسامها واختصاصاتها الحالية والمستقبلية، دون حاجة لإعادة التعيين عند إضافة اختصاص جديد لها.</Alert>
                        <FormControl fullWidth>
                            <InputLabel id="advisor-colleges-label">الكليات (تشمل كل أقسامها تلقائيًا)</InputLabel>
                            <Select
                                labelId="advisor-colleges-label"
                                multiple
                                value={selectedCollegeIds}
                                label="الكليات (تشمل كل أقسامها تلقائيًا)"
                                onChange={(event) => setSelectedCollegeIds(typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)}
                                renderValue={(selected) => `${selected.length} كلية محددة`}
                            >
                                {colleges.map((college) => (
                                    <MenuItem key={college.id} value={college.id}>
                                        <Checkbox checked={selectedCollegeIds.includes(college.id)} />
                                        <ListItemText primary={college.nameAr} />
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <FormControl fullWidth>
                            <InputLabel id="advisor-programs-label">اختصاصات محددة (اختياري، بالإضافة إلى الكليات)</InputLabel>
                            <Select
                                labelId="advisor-programs-label"
                                multiple
                                value={selectedProgramIds}
                                label="اختصاصات محددة (اختياري، بالإضافة إلى الكليات)"
                                onChange={(event) => setSelectedProgramIds(typeof event.target.value === 'string' ? event.target.value.split(',') : event.target.value)}
                                renderValue={(selected) => `${selected.length} اختصاص محدد`}
                            >
                                {programs.map((program) => (
                                    <MenuItem key={program.id} value={program.id}>
                                        <Checkbox checked={selectedProgramIds.includes(program.id)} />
                                        <ListItemText primary={program.department?.nameAr ? `${program.department.nameAr} — ${program.nameAr}` : program.nameAr} secondary={program.college?.nameAr ?? program.department?.college?.nameAr ?? 'كلية غير محددة'} />
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        {programs.length === 0 && <Alert severity="warning">أضف الكليات والأقسام والاختصاصات أولًا قبل إسنادها.</Alert>}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button disabled={saving} onClick={() => setScopeDialogOpen(false)}>إلغاء</Button>
                    <Button variant="contained" disabled={saving} onClick={() => void saveAdvisorScopes()}>{saving ? 'جارٍ الحفظ...' : 'حفظ التعيين'}</Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
