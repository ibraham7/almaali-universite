import GroupsRoundedIcon from '@mui/icons-material/GroupsRounded';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import {
    Alert,
    Box,
    Button,
    Card,
    CardContent,
    Checkbox,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    FormControl,
    InputAdornment,
    MenuItem,
    Select,
    Stack,
    TextField,
    Typography,
} from '@mui/material';

import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import SchoolOutlinedIcon from '@mui/icons-material/SchoolOutlined';
import MenuBookOutlinedIcon from '@mui/icons-material/MenuBookOutlined';
import DownloadRoundedIcon from '@mui/icons-material/DownloadRounded';

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import axios from 'axios';
import { useNavigate } from 'react-router-dom';

import {
    getStudent,
    getStudents,
    type StudentDetails,
    type StudentListItem,
} from '../../api/students';
import { useAuth } from '../../auth/AuthContext';
import StudentFormDialog from './StudentFormDialog';
import StudentImportDialog from './StudentImportDialog';
import ApproveRegistrationDialog from './ApproveRegistrationDialog';
import TransferCollegeDialog from './TransferCollegeDialog';
import { STUDENT_STATUS_LABEL, bulkDeleteStudents, getStudentCapabilities, studentStatusColor, studentStatusLabel } from '../../api/students';
import ChangeStudentStatusDialog from './ChangeStudentStatusDialog';
import { getColleges, getDepartments, getPrograms, type College, type Department, type Program } from '../../api/academicStructure';

function getErrorMessage(
    error: unknown,
) {
    if (axios.isAxiosError(error)) {
        const data = error.response?.data as
            | {
                message?:
                | string
                | string[];
            }
            | undefined;

        if (
            Array.isArray(data?.message)
        ) {
            return data.message.join('، ');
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

function fullName(
    student: Pick<
        StudentListItem,
        | 'firstName'
        | 'middleName'
        | 'familyName'
    >,
) {
    return [
        student.firstName,
        student.middleName,
        student.familyName,
    ]
        .filter(Boolean)
        .join(' ');
}

function statusLabel(
    status?: string,
) {
    switch (status) {
        case 'ACTIVE':
            return 'نشط';

        case 'SUSPENDED':
            return 'موقوف';

        case 'LOCKED':
            return 'مقفل';

        case 'DISABLED':
            return 'معطل';

        case 'PENDING_VERIFICATION':
            return 'بانتظار التفعيل';

        case 'DRAFT':
            return 'مسودة';

        case 'PENDING':
            return 'بانتظار الموافقة';

        case 'APPROVED':
            return 'معتمد';

        case 'CONFIRMED':
            return 'مؤكد';

        case 'REJECTED':
            return 'مرفوض';

        case 'DROPPED':
            return 'منسحب';

        case 'CANCELLED':
            return 'ملغى';

        default:
            return status ?? 'غير محدد';
    }
}

function exportStudentsCsv(items: StudentListItem[]) {
    const cell = (value: unknown) => {
        let text = String(value ?? '');
        if (/^[=+@\-\t\r]/.test(text)) text = `'${text}`;
        return `"${text.replaceAll('"', '""')}"`;
    };
    const rows = [
        ['الرقم الجامعي', 'اسم الطالب', 'البريد', 'حالة الطالب', 'حالة الحساب', 'آخر دخول'],
        ...items.map((student) => [student.universityId, fullName(student), student.user?.email ?? student.universityEmail ?? '', studentStatusLabel(student.status), student.user ? statusLabel(student.user.status) : 'لا يوجد حساب', student.user?.lastLoginAt ?? '']),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'students-export.csv';
    anchor.click();
    URL.revokeObjectURL(url);
}

export default function StudentsPage() {
    const { user } = useAuth();
    const canManage = user?.role === 'REGISTRAR' || user?.role === 'SYSTEM_ADMIN';
    // المشرف الأكاديمي: الخادم يرجّع طلاب كلياته فقط، فلا معنى لفلتر الكلية؛ أقسام فلتره من كليات طلابه.
    const isAdvisor = user?.role === 'ADVISOR';
    const navigate = useNavigate();
    const [formOpen, setFormOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [transferOpen, setTransferOpen] = useState(false);
    const [statusOpen, setStatusOpen] = useState(false);
    // وضع التجريب: تحديد وحذف جماعي (مغلق افتراضياً، يُفعَّل من إعدادات السيرفر لمدير النظام فقط)
    const [bulkDeleteAllowed, setBulkDeleteAllowed] = useState(false);
    const [selectMode, setSelectMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
    const [bulkDeleteWord, setBulkDeleteWord] = useState('');
    const [bulkDeleteBusy, setBulkDeleteBusy] = useState(false);
    const [bulkDeleteError, setBulkDeleteError] = useState('');
    const [approveTargets, setApproveTargets] = useState<Array<{ id: string; universityId: string; name: string }> | null>(null);
    const [editingStudent, setEditingStudent] = useState<StudentListItem | null>(null);
    const [students, setStudents] =
        useState<StudentListItem[]>([]);

    const [
        selectedStudent,
        setSelectedStudent,
    ] =
        useState<StudentDetails | null>(
            null,
        );

    const [search, setSearch] =
        useState('');

    const [status, setStatus] =
        useState('');
    const [accountStatus, setAccountStatus] = useState('');
    const [collegeId, setCollegeId] = useState('');
    const [departmentId, setDepartmentId] = useState('');
    const [programId, setProgramId] = useState('');
    const [colleges, setColleges] = useState<College[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [programs, setPrograms] = useState<Program[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [
        detailsLoading,
        setDetailsLoading,
    ] = useState(false);

    const [error, setError] =
        useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const [dialogOpen, setDialogOpen] =
        useState(false);

    const loadStudents =
        useCallback(async () => {
            try {
                setLoading(true);
                setError(null);

                const data =
                    await getStudents();

                setStudents(data);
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
        void loadStudents();
    }, [loadStudents]);

    useEffect(() => {
        let active = true;
        Promise.all([getColleges(), getDepartments(), getPrograms()])
            .then(([collegeItems, departmentItems, programItems]) => {
                if (active) {
                    setColleges(collegeItems);
                    setDepartments(departmentItems);
                    setPrograms(programItems);
                }
            })
            .catch(() => { if (active) setError('تعذر تحميل خيارات تصفية الطلاب.'); });
        return () => { active = false; };
    }, []);

    const filteredStudents =
        useMemo(() => {
            const normalized =
                search
                    .trim()
                    .toLowerCase();

            return students.filter(
                (student) => {
                    if (
                        status &&
                        student.status !== status
                    ) {
                        return false;
                    }
                    if (accountStatus === 'NO_ACCOUNT' && student.user) return false;
                    if (accountStatus === 'HAS_ACCOUNT' && !student.user) return false;
                    if (accountStatus === 'PENDING_VERIFICATION' && student.user?.status !== 'PENDING_VERIFICATION') return false;
                    if (collegeId && student.collegeId !== collegeId) return false;
                    if (departmentId && student.departmentId !== departmentId) return false;
                    if (programId && student.programId !== programId) return false;

                    if (!normalized) {
                        return true;
                    }

                    const values = [
                        student.universityId,
                        student.firstName,
                        student.middleName,
                        student.familyName,
                        student.englishName,
                        student.universityEmail,
                        student.user?.email,
                        // الأرقام الجامعية السابقة (بعد النقل بين الكليات)
                        ...(student.numberHistory ?? []).map((item) => item.universityId),
                    ];

                    return values.some(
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
            students,
            search,
            status,
            accountStatus,
            collegeId,
            departmentId,
            programId,
        ]);

    useEffect(() => {
        let active = true;
        getStudentCapabilities().then((value) => { if (active) setBulkDeleteAllowed(value.bulkDelete); }).catch(() => undefined);
        return () => { active = false; };
    }, []);
    const toggleSelected = (id: string) => setSelectedIds((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });
    async function confirmBulkDelete() {
        setBulkDeleteBusy(true); setBulkDeleteError('');
        try {
            const result = await bulkDeleteStudents([...selectedIds], bulkDeleteWord);
            setSuccess(`تم حذف ${result.deleted} طالب (وضع التجريب).`);
            setBulkDeleteOpen(false); setBulkDeleteWord(''); setSelectedIds(new Set()); setSelectMode(false);
            await loadStudents();
        } catch (requestError) { setBulkDeleteError(getErrorMessage(requestError)); }
        finally { setBulkDeleteBusy(false); }
    }
    const pendingStudents = filteredStudents.filter((student) => !student.studyPlanId);
    const studentsWithoutPlan = pendingStudents.length;
    const toTarget = (student: StudentListItem) => ({ id: student.id, universityId: student.universityId, name: [student.firstName, student.middleName, student.familyName].filter(Boolean).join(' ') });

    async function openStudent(
        student: StudentListItem,
    ) {
        try {
            setDialogOpen(true);
            setDetailsLoading(true);
            setSelectedStudent(null);
            setError(null);

            const data =
                await getStudent(student.id);

            setSelectedStudent(data);
        } catch (requestError) {
            setError(
                getErrorMessage(
                    requestError,
                ),
            );
        } finally {
            setDetailsLoading(false);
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
                        جاري تحميل الطلاب...
                    </Typography>
                </Stack>
            </Box>
        );
    }

    return (
        <Box>
            <PageHeader icon={<GroupsRoundedIcon />} tone="green">
              <Box>
                <Typography
                    variant="h4"
                    sx={{
                        fontSize: {
                            xs: 25,
                            md: 30,
                        },
                        mb: 0.8,
                    }}
                >
                    الطلاب
                </Typography>

                <Typography
                    color="text.secondary"
                    sx={{ fontSize: 14 }}
                >
                    استعراض الطلاب
                    وبياناتهم الأكاديمية
                    وحالة التسجيل.
                </Typography>
              </Box>
              {canManage && <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ width: { xs: '100%', sm: 'auto' } }}>
                <Button fullWidth sx={{ width: { sm: 'auto' } }} variant="outlined" startIcon={<DownloadRoundedIcon />} onClick={() => exportStudentsCsv(filteredStudents)}>تصدير CSV</Button>
                <Button fullWidth sx={{ width: { sm: 'auto' } }} variant="outlined" onClick={() => setImportOpen(true)}>استيراد Excel</Button>
                <Button fullWidth sx={{ width: { sm: 'auto' } }} variant="contained" onClick={() => { setEditingStudent(null); setFormOpen(true); }}>إضافة طالب</Button>
              </Stack>}
            </PageHeader>

            {error && (
                <Alert
                    severity="error"
                    onClose={() =>
                        setError(null)
                    }
                    sx={{ mb: 2 }}
                >
                    {error}
                </Alert>
            )}
            {success && <Alert severity="success" onClose={() => setSuccess(null)} sx={{ mb: 2 }}>{success}</Alert>}

            <Card sx={{ mb: 2.5 }}>
                <CardContent
                    sx={{
                        p: '20px !important',
                    }}
                >
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: {
                                xs: '1fr',
                                md: 'repeat(2, minmax(0, 1fr))',
                            },
                            gap: 2,
                        }}
                    >
                        <TextField
                            value={search}
                            onChange={(event) =>
                                setSearch(
                                    event.target.value,
                                )
                            }
                            placeholder="ابحث بالاسم أو الرقم الجامعي أو البريد..."
                            slotProps={{
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchRoundedIcon
                                                sx={{
                                                    color:
                                                        'text.secondary',
                                                }}
                                            />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                        />

                        <FormControl fullWidth>
                            <Select
                                value={status}
                                displayEmpty
                                onChange={(event) =>
                                    setStatus(
                                        event.target
                                            .value,
                                    )
                                }
                            >
                                <MenuItem value="">
                                    جميع الحالات
                                </MenuItem>

                                <MenuItem value="PENDING_REGISTRATION">{STUDENT_STATUS_LABEL.PENDING_REGISTRATION}</MenuItem>

                                <MenuItem value="CONTINUING">{STUDENT_STATUS_LABEL.CONTINUING}</MenuItem>

                                <MenuItem value="DEFERRED">{STUDENT_STATUS_LABEL.DEFERRED}</MenuItem>

                                <MenuItem value="WITHDRAWN">{STUDENT_STATUS_LABEL.WITHDRAWN}</MenuItem>

                                <MenuItem value="DISMISSED">{STUDENT_STATUS_LABEL.DISMISSED}</MenuItem>

                                <MenuItem value="GRADUATED">{STUDENT_STATUS_LABEL.GRADUATED}</MenuItem>

                                <MenuItem value="DEREGISTERED">{STUDENT_STATUS_LABEL.DEREGISTERED}</MenuItem>

                            </Select>
                        </FormControl>

                        {canManage && <TextField select label="حالة الحساب" value={accountStatus} onChange={(event) => setAccountStatus(event.target.value)}>
                            <MenuItem value="">جميع الحسابات</MenuItem>
                            <MenuItem value="NO_ACCOUNT">لا يوجد حساب</MenuItem>
                            <MenuItem value="PENDING_VERIFICATION">بانتظار التفعيل</MenuItem>
                            <MenuItem value="HAS_ACCOUNT">لديه حساب</MenuItem>
                        </TextField>}

                        {!isAdvisor && (
                            <TextField select label="الكلية" value={collegeId}
                                onChange={(event) => { setCollegeId(event.target.value); setDepartmentId(''); setProgramId(''); }}>
                                <MenuItem value="">جميع الكليات</MenuItem>
                                {colleges.map((item) => <MenuItem key={item.id} value={item.id}>{item.nameAr}</MenuItem>)}
                            </TextField>
                        )}
                        <TextField select label="القسم / التخصص" value={departmentId} disabled={!isAdvisor && !collegeId}
                            onChange={(event) => { setDepartmentId(event.target.value); setProgramId(''); }}>
                            <MenuItem value="">جميع الأقسام</MenuItem>
                            {departments.filter((item) => (isAdvisor ? students.some((student) => student.collegeId === item.collegeId) : item.collegeId === collegeId)).map((item) => <MenuItem key={item.id} value={item.id}>{item.nameAr}</MenuItem>)}
                        </TextField>
                        <TextField select label="البرنامج (بكالوريوس، دبلوم...)" value={programId} disabled={!departmentId}
                            onChange={(event) => setProgramId(event.target.value)}>
                            <MenuItem value="">جميع البرامج</MenuItem>
                            {programs.filter((item) => item.departmentId === departmentId).map((item) => <MenuItem key={item.id} value={item.id}>{item.nameAr}</MenuItem>)}
                        </TextField>
                    </Box>
                </CardContent>
            </Card>

            <Box
                sx={{
                    display: 'flex',
                    justifyContent:
                        'space-between',
                    alignItems: 'center',
                    mb: 2,
                }}
            >
                <Typography
                    variant="h6"
                    sx={{ fontWeight: 700 }}
                >
                    قائمة الطلاب
                </Typography>

                <Chip
                    label={`${filteredStudents.length} طالب`}
                />
            </Box>

            {studentsWithoutPlan > 0 && (
                <Alert severity="info" sx={{ mb: 2 }}
                    action={canManage ? <Button color="inherit" size="small" onClick={() => setApproveTargets(pendingStudents.map(toTarget))}>اعتماد التسجيل</Button> : undefined}>
                    {`${studentsWithoutPlan} طالب بانتظار اعتماد التسجيل (غير مرتبطين بخطة دراسية، ولا يستطيعون تسجيل المقررات). عند الاعتماد يُربطون بالخطة. صفّ القائمة بالكلية أو القسم أو البحث أولاً لاعتماد مجموعة محددة.`}
                </Alert>
            )}

            {bulkDeleteAllowed && (
                <Alert severity="warning" sx={{ mb: 2 }}
                    action={!selectMode ? (
                        <Button color="inherit" size="small" onClick={() => setSelectMode(true)}>تحديد وحذف</Button>
                    ) : undefined}>
                    وضع التجريب: الحذف الجماعي للطلاب مفعَّل (مدير النظام فقط). يُحذف الطالب مع تسجيلاته ونتائجه وحسابه، ولا يمكن التراجع.
                    {selectMode && (
                        <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Button size="small" variant="outlined" onClick={() => setSelectedIds(new Set(filteredStudents.map((student) => student.id)))}>
                                {`تحديد الكل (${filteredStudents.length})`}
                            </Button>
                            <Button size="small" variant="outlined" onClick={() => setSelectedIds(new Set())}>إلغاء التحديد</Button>
                            <Button size="small" color="error" variant="contained" disabled={selectedIds.size === 0}
                                onClick={() => { setBulkDeleteError(''); setBulkDeleteWord(''); setBulkDeleteOpen(true); }}>
                                {`حذف المحدد (${selectedIds.size})`}
                            </Button>
                            <Button size="small" onClick={() => { setSelectMode(false); setSelectedIds(new Set()); }}>خروج من وضع التحديد</Button>
                        </Stack>
                    )}
                </Alert>
            )}

            {filteredStudents.length ===
                0 ? (
                <Card>
                    <CardContent>
                        <Box
                            sx={{
                                minHeight: 220,
                                display: 'grid',
                                placeItems: 'center',
                                textAlign: 'center',
                            }}
                        >
                            <Box>
                                <PersonOutlineRoundedIcon
                                    sx={{
                                        fontSize: 44,
                                        color:
                                            'text.secondary',
                                        mb: 1,
                                    }}
                                />

                                <Typography
                                    variant="h6"
                                    sx={{ mb: 0.5 }}
                                >
                                    لا يوجد طلاب
                                </Typography>

                                <Typography
                                    color="text.secondary"
                                    sx={{
                                        fontSize: 13,
                                    }}
                                >
                                    لا توجد نتائج مطابقة
                                    للبحث الحالي.
                                </Typography>
                            </Box>
                        </Box>
                    </CardContent>
                </Card>
            ) : (
                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: {
                            xs: '1fr',
                            lg: 'repeat(2, minmax(0, 1fr))',
                        },
                        gap: 2,
                    }}
                >
                    {filteredStudents.map(
                        (student) => {
                            const latestEnrollment =
                                student
                                    .enrollments[0];

                            return (
                                <Card
                                    key={student.id}
                                    onClick={() =>
                                        selectMode
                                            ? toggleSelected(student.id)
                                            : void openStudent(
                                                student,
                                            )
                                    }
                                    sx={{
                                        cursor: 'pointer',

                                        transition:
                                            'transform 150ms ease, box-shadow 150ms ease',

                                        '&:hover': {
                                            transform:
                                                'translateY(-2px)',

                                            boxShadow: 4,
                                        },
                                    }}
                                >
                                    <CardContent
                                        sx={{
                                            p: '22px !important',
                                        }}
                                    >
                                        <Stack
                                            direction="row"
                                            spacing={2}
                                            sx={{
                                                alignItems:
                                                    'flex-start',
                                            }}
                                        >
                                            {selectMode && (
                                                <Checkbox
                                                    checked={selectedIds.has(student.id)}
                                                    onClick={(event) => event.stopPropagation()}
                                                    onChange={() => toggleSelected(student.id)}
                                                    sx={{ mt: 0.5 }}
                                                />
                                            )}
                                            <Box
                                                sx={{
                                                    width: 48,
                                                    height: 48,

                                                    borderRadius: 2,

                                                    display:
                                                        'grid',

                                                    placeItems:
                                                        'center',

                                                    bgcolor:
                                                        'rgba(6,45,86,0.08)',

                                                    color:
                                                        '#062D56',

                                                    flexShrink: 0,
                                                }}
                                            >
                                                <PersonOutlineRoundedIcon />
                                            </Box>

                                            <Box
                                                sx={{
                                                    minWidth: 0,
                                                    flex: 1,
                                                }}
                                            >
                                                <Stack
                                                    direction="row"
                                                    spacing={1}
                                                    useFlexGap
                                                    sx={{
                                                        justifyContent:
                                                            'space-between',

                                                        flexWrap:
                                                            'wrap',

                                                        mb: 0.8,
                                                    }}
                                                >
                                                    <Typography
                                                        variant="h6"
                                                        sx={{
                                                            fontWeight:
                                                                700,
                                                        }}
                                                    >
                                                        {fullName(
                                                            student,
                                                        )}
                                                    </Typography>

                                                    <Chip
                                                        size="small"
                                                        color={studentStatusColor(student.status)}
                                                        label={studentStatusLabel(student.status) + (student.status === 'DEFERRED' && student.deferredUntil ? ` حتى ${student.deferredUntil.slice(0, 10)}` : '')}
                                                    />

                                                    {(!student.nationalId || !student.birthPlace) && (
                                                        <Chip
                                                            size="small"
                                                            variant="outlined"
                                                            label="بيانات الهوية غير مكتملة"
                                                        />
                                                    )}

                                                </Stack>

                                                <Typography
                                                    color="text.secondary"
                                                    sx={{
                                                        fontSize: 13,
                                                        mb: 1.5,
                                                    }}
                                                >
                                                    {
                                                        student.universityId
                                                    }
                                                </Typography>

                                                <Stack
                                                    spacing={0.7}
                                                >
                                                    <Stack
                                                        direction="row"
                                                        spacing={0.7}
                                                        sx={{
                                                            alignItems:
                                                                'center',
                                                        }}
                                                    >
                                                        <EmailOutlinedIcon
                                                            sx={{
                                                                fontSize:
                                                                    17,

                                                                color:
                                                                    'text.secondary',
                                                            }}
                                                        />

                                                        <Typography
                                                            color="text.secondary"
                                                            sx={{
                                                                fontSize:
                                                                    12,
                                                            }}
                                                        >
                                                            {student
                                                                .universityEmail ??
                                                                student
                                                                    .user
                                                                    ?.email ??
                                                                'لا يوجد بريد'}
                                                        </Typography>
                                                    </Stack>

                                                    <Stack
                                                        direction="row"
                                                        spacing={0.7}
                                                        sx={{
                                                            alignItems:
                                                                'center',
                                                        }}
                                                    >
                                                        <SchoolOutlinedIcon
                                                            sx={{
                                                                fontSize:
                                                                    17,

                                                                color:
                                                                    'text.secondary',
                                                            }}
                                                        />

                                                        <Typography
                                                            color="text.secondary"
                                                            sx={{
                                                                fontSize:
                                                                    12,
                                                            }}
                                                        >
                                                            حالة التسجيل:{' '}
                                                            {latestEnrollment
                                                                ? statusLabel(
                                                                    latestEnrollment.status,
                                                                )
                                                                : 'لا يوجد تسجيل'}
                                                        </Typography>
                                                    </Stack>
                                                </Stack>
                                            </Box>
                                        </Stack>
                                    </CardContent>
                                </Card>
                            );
                        },
                    )}
                </Box>
            )}

            <Dialog
                open={dialogOpen}
                onClose={() =>
                    setDialogOpen(false)
                }
                fullWidth
                maxWidth="md"
            >
                <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    تفاصيل الطالب
                    {selectedStudent && <Stack direction="row" spacing={1}>
                        {canManage && <Button onClick={() => { setDialogOpen(false); setStatusOpen(true); }}>تغيير الحالة</Button>}
                        {canManage && <Button color="warning" onClick={() => { setDialogOpen(false); setTransferOpen(true); }}>نقل إلى كلية أخرى</Button>}
                        {canManage && !selectedStudent.studyPlanId && <Button variant="contained" color="success" onClick={() => { setDialogOpen(false); setApproveTargets([toTarget(selectedStudent)]); }}>اعتماد التسجيل</Button>}
                        {selectedStudent.studyPlanId && selectedStudent.status === 'CONTINUING' && <Button variant="contained" startIcon={<MenuBookOutlinedIcon />} onClick={() => navigate(`/advisor/student-registration?universityId=${encodeURIComponent(selectedStudent.universityId)}`)}>تسجيل مقررات</Button>}
                        {canManage && <>
                            <Button onClick={() => { setEditingStudent(selectedStudent); setDialogOpen(false); setFormOpen(true); }}>تعديل البيانات</Button>
                        </>}
                    </Stack>}
                </DialogTitle>

                <DialogContent dividers>
                    {detailsLoading ? (
                        <Box
                            sx={{
                                minHeight: 280,
                                display: 'grid',
                                placeItems: 'center',
                            }}
                        >
                            <CircularProgress />
                        </Box>
                    ) : !selectedStudent ? (
                        <Alert severity="error">
                            تعذر تحميل بيانات الطالب.
                        </Alert>
                    ) : (
                        <Stack spacing={3}>
                            <Box>
                                <Typography
                                    variant="h5"
                                    sx={{
                                        fontWeight: 700,
                                        mb: 0.5,
                                    }}
                                >
                                    {fullName(
                                        selectedStudent,
                                    )}
                                </Typography>

                                <Typography
                                    color="text.secondary"
                                >
                                    {
                                        selectedStudent.universityId
                                    }
                                </Typography>

                                {selectedStudent.numberHistory && selectedStudent.numberHistory.length > 0 && (
                                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                                        {`أرقام جامعية سابقة: ${selectedStudent.numberHistory.map((item) => `${item.universityId} (حتى ${new Date(item.validTo).toLocaleDateString('ar-SY')})`).join('، ')}`}
                                    </Typography>
                                )}
                            </Box>

                            <Divider />

                            <Box
                                sx={{
                                    display: 'grid',

                                    gridTemplateColumns: {
                                        xs: '1fr',
                                        sm: 'repeat(2, 1fr)',
                                    },

                                    gap: 2,
                                }}
                            >
                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        الحالة
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                        }}
                                    >
                                        {statusLabel(
                                            selectedStudent.status,
                                        )}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        البريد الجامعي
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                        }}
                                    >
                                        {selectedStudent
                                            .universityEmail ??
                                            '—'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        الجنسية
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                        }}
                                    >
                                        {selectedStudent
                                            .nationality ??
                                            '—'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        الهاتف
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                        }}
                                    >
                                        {selectedStudent
                                            .phone ??
                                            '—'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        معرف الخطة الدراسية
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                            wordBreak:
                                                'break-all',
                                        }}
                                    >
                                        {selectedStudent
                                            .studyPlanId ??
                                            '—'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography
                                        variant="caption"
                                        color="text.secondary"
                                    >
                                        معرف المستوى
                                    </Typography>

                                    <Typography
                                        sx={{
                                            fontWeight: 600,
                                            wordBreak:
                                                'break-all',
                                        }}
                                    >
                                        {selectedStudent
                                            .academicYearId ??
                                            '—'}
                                    </Typography>
                                </Box>
                            </Box>

                            <Divider />

                            <Box>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{
                                        alignItems: 'center',
                                        mb: 2,
                                    }}
                                >
                                    <MenuBookOutlinedIcon />

                                    <Typography
                                        variant="h6"
                                        sx={{
                                            fontWeight: 700,
                                        }}
                                    >
                                        التسجيلات الدراسية
                                    </Typography>
                                </Stack>

                                {selectedStudent
                                    .enrollments
                                    .length === 0 ? (
                                    <Alert severity="info">
                                        لا توجد تسجيلات دراسية
                                        لهذا الطالب.
                                    </Alert>
                                ) : (
                                    <Stack spacing={2}>
                                        {selectedStudent.enrollments.map(
                                            (
                                                enrollment,
                                            ) => (
                                                <Card
                                                    key={
                                                        enrollment.id
                                                    }
                                                    variant="outlined"
                                                >
                                                    <CardContent>
                                                        <Stack
                                                            direction="row"
                                                            spacing={1}
                                                            useFlexGap
                                                            sx={{
                                                                justifyContent:
                                                                    'space-between',

                                                                flexWrap:
                                                                    'wrap',

                                                                mb: 1.5,
                                                            }}
                                                        >
                                                            <Typography
                                                                sx={{
                                                                    fontWeight:
                                                                        700,
                                                                }}
                                                            >
                                                                التسجيل الدراسي
                                                            </Typography>

                                                            <Chip
                                                                size="small"
                                                                label={statusLabel(
                                                                    enrollment.status,
                                                                )}
                                                            />
                                                        </Stack>

                                                        {enrollment
                                                            .items
                                                            .length ===
                                                            0 ? (
                                                            <Typography
                                                                color="text.secondary"
                                                                sx={{
                                                                    fontSize:
                                                                        13,
                                                                }}
                                                            >
                                                                لا توجد مقررات
                                                                ضمن هذا التسجيل.
                                                            </Typography>
                                                        ) : (
                                                            <Stack
                                                                spacing={1}
                                                            >
                                                                {enrollment.items.map(
                                                                    (
                                                                        item,
                                                                    ) => (
                                                                        <Box
                                                                            key={
                                                                                item.id
                                                                            }
                                                                            sx={{
                                                                                p: 1.5,

                                                                                border:
                                                                                    '1px solid',

                                                                                borderColor:
                                                                                    'divider',

                                                                                borderRadius:
                                                                                    2,
                                                                            }}
                                                                        >
                                                                            <Typography
                                                                                sx={{
                                                                                    fontWeight:
                                                                                        700,
                                                                                }}
                                                                            >
                                                                                {
                                                                                    item
                                                                                        .course
                                                                                        .nameAr
                                                                                }
                                                                            </Typography>

                                                                            <Typography
                                                                                color="text.secondary"
                                                                                sx={{
                                                                                    fontSize:
                                                                                        12,
                                                                                }}
                                                                            >
                                                                                {
                                                                                    item
                                                                                        .course
                                                                                        .code
                                                                                }
                                                                                {' • '}
                                                                                الشعبة{' '}
                                                                                {
                                                                                    item
                                                                                        .section
                                                                                        .sectionNumber
                                                                                }
                                                                                {' • '}
                                                                                {
                                                                                    item
                                                                                        .course
                                                                                        .credits
                                                                                }{' '}
                                                                                ساعات
                                                                            </Typography>
                                                                        </Box>
                                                                    ),
                                                                )}
                                                            </Stack>
                                                        )}
                                                    </CardContent>
                                                </Card>
                                            ),
                                        )}
                                    </Stack>
                                )}
                            </Box>
                        </Stack>
                    )}
                </DialogContent>
            </Dialog>
            {canManage && <StudentFormDialog open={formOpen} student={editingStudent}
                onClose={() => setFormOpen(false)}
                onSaved={() => { void loadStudents(); }} />}
            <Dialog open={bulkDeleteOpen} onClose={() => !bulkDeleteBusy && setBulkDeleteOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle>تأكيد حذف الطلاب المحددين</DialogTitle>
                <DialogContent>
                    <Stack spacing={2} sx={{ pt: 1 }}>
                        {bulkDeleteError && <Alert severity="error">{bulkDeleteError}</Alert>}
                        <Alert severity="warning">
                            {`سيُحذف ${selectedIds.size} طالب نهائياً مع تسجيلاتهم ونتائجهم وحساباتهم وتذاكر دعمهم. هذا للتجربة فقط ولا يمكن التراجع.`}
                        </Alert>
                        <TextField autoFocus fullWidth label="اكتب كلمة «حذف» للتأكيد" value={bulkDeleteWord}
                            onChange={(event) => setBulkDeleteWord(event.target.value)} />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button disabled={bulkDeleteBusy} onClick={() => setBulkDeleteOpen(false)}>إلغاء</Button>
                    <Button color="error" variant="contained" disabled={bulkDeleteBusy || bulkDeleteWord.trim() !== 'حذف'} onClick={() => void confirmBulkDelete()}>
                        {bulkDeleteBusy ? 'جارٍ الحذف...' : 'حذف نهائي'}
                    </Button>
                </DialogActions>
            </Dialog>
            {canManage && <ChangeStudentStatusDialog open={statusOpen} role={user?.role}
                student={selectedStudent ? { id: selectedStudent.id, universityId: selectedStudent.universityId, name: fullName(selectedStudent), status: selectedStudent.status, deferredUntil: selectedStudent.deferredUntil } : null}
                onClose={() => setStatusOpen(false)}
                onDone={(message) => { setSuccess(message); setSelectedStudent(null); void loadStudents(); }} />}
            {canManage && <TransferCollegeDialog open={transferOpen}
                student={selectedStudent ? { id: selectedStudent.id, universityId: selectedStudent.universityId, name: fullName(selectedStudent), collegeId: selectedStudent.collegeId } : null}
                onClose={() => setTransferOpen(false)}
                onDone={(message) => { setSuccess(message); setSelectedStudent(null); void loadStudents(); }} />}
            {canManage && <ApproveRegistrationDialog open={approveTargets !== null} students={approveTargets ?? []}
                onClose={() => setApproveTargets(null)}
                onDone={(message) => { setSuccess(message); void loadStudents(); }} />}
            {canManage && <StudentImportDialog open={importOpen}
                onClose={() => setImportOpen(false)}
                onImported={(message) => { setSuccess(message); void loadStudents(); }} />}
        </Box>
    );
}
