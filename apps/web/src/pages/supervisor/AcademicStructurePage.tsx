import { tr } from './i18n';
import { joinList, tTerm, tc } from '../../i18n';
import { PageHeader } from '../../components/dashboard/DashboardKit';
import { cohortRangeLabel } from '../../api/studyPlan';
import { Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';

import AddRoundedIcon from '@mui/icons-material/AddRounded';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import AccountBalanceRoundedIcon from '@mui/icons-material/AccountBalanceRounded';
import ApartmentRoundedIcon from '@mui/icons-material/ApartmentRounded';
import SchoolRoundedIcon from '@mui/icons-material/SchoolRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';

import {
    useCallback,
    useEffect,
    useMemo,
    useState,
} from 'react';

import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { isAcademicReadOnly } from '../../auth/academicAccess';
import { getMyAdvisorPrograms } from '../../api/advisors';

import {
    createAcademicLevel,
    createCollege,
    createDepartment,
    createProgram,
    createSemester,
    createStudyPlan,
    approveStudyPlan,
    createStudyPlanVersion,
    STUDY_PLAN_STATUS_LABEL,
    getAcademicLevels,
    getColleges,
    getDepartments,
    getPrograms,
    getSemesters,
    getStudyPlans,
    updateAcademicLevel,
    updateCollege,
    updateDepartment,
    updateProgram,
    PROGRAM_LEVEL_OPTIONS,
    type ProgramLevel,
    type CollegeType,
    COLLEGE_TYPE_OPTIONS,
    updateSemester,
    updateStudyPlan,
    type AcademicLevel,
    type College,
    type Department,
    type Program,
    type Semester,
    type StudyPlan,
} from '../../api/academicStructure';

type EntityType =
    | 'college'
    | 'department'
    | 'program'
    | 'studyPlan'
    | 'level'
    | 'semester';

interface DialogForm {
    code: string;

    collegeType: CollegeType | '';

    level: ProgramLevel;

    nameAr: string;

    nameEn: string;

    number: string;

    requireMandatoryCourses: boolean;

    isActive: boolean;

    cohortYear: string;

    cohortToYear: string;

    effectiveFrom: string;
}

const emptyForm: DialogForm = {
    code: '',

    collegeType: '',

    level: 'BACHELOR',

    nameAr: '',

    nameEn: '',

    number: '1',

    requireMandatoryCourses: false,

    isActive: true,

    cohortYear: '',
    cohortToYear: '',

    effectiveFrom: '',
};

// أسماء الفصول المعتمدة: النوع (إلزامي/اختياري) يُحدَّد تلقائياً من الاسم (الأول والثاني إلزاميان، الصيفي اختياري).
// i18n-data-start: تُحفظ في القاعدة كما هي، وتُعرض عبر tTerm.
const SEMESTER_OPTIONS = [
    { number: '1', ar: 'الفصل الأول', en: 'First Semester' },
    { number: '2', ar: 'الفصل الثاني', en: 'Second Semester' },
    { number: '3', ar: 'الفصل الصيفي', en: 'Summer Semester' },
];
// i18n-data-end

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

    return tc('anUnexpectedErrorOccurred');
}

export default function AcademicStructurePage() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isAdvisor = user?.role === 'ADVISOR';
    // المسجّل اطلاع فقط على الخطط والمستويات والفصول (الخادم يرفض الكتابة)
    const academicReadOnly = isAcademicReadOnly(user);
    const [colleges, setColleges] =
        useState<College[]>([]);

    const [
        departments,
        setDepartments,
    ] = useState<Department[]>([]);

    const [programs, setPrograms] =
        useState<Program[]>([]);

    const [
        studyPlans,
        setStudyPlans,
    ] = useState<StudyPlan[]>([]);

    const [
        academicLevels,
        setAcademicLevels,
    ] = useState<AcademicLevel[]>([]);

    const [semesters, setSemesters] =
        useState<Semester[]>([]);

    const [
        selectedCollegeId,
        setSelectedCollegeId,
    ] = useState('');

    const [
        selectedDepartmentId,
        setSelectedDepartmentId,
    ] = useState('');

    const [
        selectedProgramId,
        setSelectedProgramId,
    ] = useState('');

    const [
        selectedStudyPlanId,
        setSelectedStudyPlanId,
    ] = useState('');

    const [
        selectedLevelId,
        setSelectedLevelId,
    ] = useState('');

    const [loading, setLoading] =
        useState(true);

    const [saving, setSaving] =
        useState(false);


    const [error, setError] =
        useState('');

    const [success, setSuccess] =
        useState('');

    const [
        dialogOpen,
        setDialogOpen,
    ] = useState(false);

    const [
        dialogType,
        setDialogType,
    ] =
        useState<EntityType>('college');

    const [
        editingId,
        setEditingId,
    ] = useState<string | null>(
        null,
    );

    const [form, setForm] =
        useState<DialogForm>(
            emptyForm,
        );

    const loadData =
        useCallback(async () => {
            try {
                setLoading(true);

                setError('');

                const [
                    collegesData,
                    departmentsData,
                    programsData,
                    plansData,
                    levelsData,
                    semestersData,
                    advisorAssignments,
                ] = await Promise.all([
                    getColleges(),

                    getDepartments(),

                    getPrograms(),

                    getStudyPlans(),

                    getAcademicLevels(),

                    getSemesters(),
                    isAdvisor ? getMyAdvisorPrograms() : Promise.resolve(null),
                ]);

                const assignedIds = advisorAssignments
                    ? new Set(advisorAssignments.map((item) => item.id))
                    : null;
                const visiblePrograms = assignedIds
                    ? programsData.filter((item) => assignedIds.has(item.id))
                    : programsData;
                const visibleDepartmentIds = new Set(visiblePrograms.map((item) => item.departmentId));
                const visibleCollegeIds = new Set(visiblePrograms.map((item) => item.collegeId ?? departmentsData.find((department) => department.id === item.departmentId)?.collegeId).filter((id): id is string => Boolean(id)));
                const visibleDepartments = assignedIds
                    ? departmentsData.filter((item) => visibleDepartmentIds.has(item.id))
                    : departmentsData;
                const visibleColleges = assignedIds
                    ? collegesData.filter((item) => visibleCollegeIds.has(item.id))
                    : collegesData;

                setColleges(visibleColleges);
                setDepartments(visibleDepartments);
                setPrograms(visiblePrograms);

                setStudyPlans(plansData);

                setAcademicLevels(
                    levelsData,
                );

                setSemesters(
                    semestersData,
                );

                if (
                    !selectedCollegeId &&
                    visibleColleges.length > 0
                ) {
                    setSelectedCollegeId(
                        visibleColleges[0].id,
                    );
                }
            } catch (requestError) {
                setError(
                    getErrorMessage(
                        requestError,
                    ),
                );
            } finally {
                setLoading(false);
            }
        }, [isAdvisor, selectedCollegeId]);

    useEffect(() => {
        void loadData();
    }, [loadData]);

    const selectedCollege =
        useMemo(
            () =>
                colleges.find(
                    (item) =>
                        item.id ===
                        selectedCollegeId,
                ),
            [
                colleges,
                selectedCollegeId,
            ],
        );

    const visibleDepartments =
        useMemo(
            () =>
                departments.filter(
                    (item) =>
                        item.collegeId ===
                        selectedCollegeId,
                ),
            [
                departments,
                selectedCollegeId,
            ],
        );

                const visiblePrograms =
            useMemo(
            () =>
                programs.filter((item) => selectedDepartmentId
                    ? item.departmentId === selectedDepartmentId
                    : !item.departmentId && item.collegeId === selectedCollegeId),
            [
                programs,
                selectedDepartmentId,
                selectedCollegeId,
            ],
        );

    const visibleStudyPlans =
        useMemo(
            () =>
                studyPlans.filter(
                    (item) =>
                        item.programId ===
                        selectedProgramId,
                ),
            [
                studyPlans,
                selectedProgramId,
            ],
        );

    const visibleLevels =
        useMemo(
            () =>
                academicLevels
                    .filter(
                        (item) =>
                            item.studyPlanId ===
                            selectedStudyPlanId,
                    )
                    .sort(
                        (a, b) =>
                            a.levelNumber -
                            b.levelNumber,
                    ),
            [
                academicLevels,
                selectedStudyPlanId,
            ],
        );

    const visibleSemesters =
        useMemo(
            () =>
                semesters
                    .filter(
                        (item) =>
                            item.academicYearId ===
                            selectedLevelId,
                    )
                    .sort(
                        (a, b) =>
                            a.semesterNumber -
                            b.semesterNumber,
                    ),
            [
                semesters,
                selectedLevelId,
            ],
        );

    function selectCollege(
        id: string,
    ) {
        setSelectedCollegeId(id);

        setSelectedDepartmentId('');

        setSelectedProgramId('');

        setSelectedStudyPlanId('');

        setSelectedLevelId('');
    }

    function selectDepartment(
        id: string,
    ) {
        setSelectedDepartmentId(id);

        setSelectedProgramId('');

        setSelectedStudyPlanId('');

        setSelectedLevelId('');
    }

    function selectProgram(
        id: string,
    ) {
        setSelectedProgramId(id);

        setSelectedStudyPlanId('');

        setSelectedLevelId('');
    }

    function selectStudyPlan(
        id: string,
    ) {
        setSelectedStudyPlanId(id);

        setSelectedLevelId('');
    }

    function openCreate(
        type: EntityType,
    ) {
        setDialogType(type);

        setEditingId(null);

        setForm(emptyForm);

        setError('');

        setDialogOpen(true);
    }

    // اعتماد مسودة الخطة، أو إنشاء إصدار جديد (مسودة) من المعتمدة. الإصدار الحالي لا يتأثر وطلابه يبقون عليه.
    async function planAction(kind: 'approve' | 'version', id: string, name: string) {
        const ask = kind === 'approve'
            ? tr('approveThePlanItBecomesLocked', { name })
            : tr('createANewVersionOfThe', { name });
        if (!window.confirm(ask)) return;
        try {
            setError('');
            if (kind === 'approve') await approveStudyPlan(id);
            else await createStudyPlanVersion(id);
            setSuccess(kind === 'approve' ? tr('thePlanWasApproved', { name }) : tr('aNewVersionOfWasCreated', { name }));
            await loadData();
        } catch (cause) {
            setError(getErrorMessage(cause));
        }
    }

    // تعطيل/تفعيل كلية أو قسم أو برنامج (لا حذف). المعطّل لا يُختار لطلاب جدد ولا لخطط جديدة، وبياناته تبقى.
    async function toggleActive(kind: 'college' | 'department' | 'program', id: string, name: string, enable: boolean) {
        const label = kind === 'college' ? tr('college') : kind === 'department' ? tr('department') : tr('program');
        if (!enable && !window.confirm(tr('deactivateItsStudentsAndPlansStay', { label, name, v2: kind !== 'program' ? tr('includingEverythingUnderIt') : '' }))) return;
        try {
            setError('');
            if (kind === 'college') await updateCollege(id, { isActive: enable });
            else if (kind === 'department') await updateDepartment(id, { isActive: enable });
            else await updateProgram(id, { isActive: enable });
            setSuccess(`${enable ? tr('activated') : tr('deactivated')} ${label} «${name}».`);
            await loadData();
        } catch (cause) {
            setError(axios.isAxiosError(cause) && typeof cause.response?.data?.message === 'string' ? cause.response.data.message : tr('theOperationCouldNotBeCompleted'));
        }
    }

    function openEdit(
        type: EntityType,

        item:
            | College
            | Department
            | Program
            | StudyPlan
            | AcademicLevel
            | Semester,
    ) {
        setDialogType(type);

        setEditingId(item.id);

        setForm({
            code:
                'code' in item && typeof item.code === 'string'
                    ? item.code
                    : '',

            collegeType:
                'type' in item && (item.type === 'THEORETICAL' || item.type === 'APPLIED')
                    ? item.type
                    : '',

            level:
                'level' in item && typeof item.level === 'string'
                    ? (item.level as ProgramLevel)
                    : 'BACHELOR',

            nameAr:
                item.nameAr,

            nameEn:
                item.nameEn ?? '',

            number:
                'levelNumber' in item
                    ? String(
                        item.levelNumber,
                    )
                    : 'semesterNumber' in
                        item
                        ? String(
                            item.semesterNumber,
                        )
                        : '1',

            requireMandatoryCourses:
                'requireMandatoryCourses' in
                    item
                    ? item.requireMandatoryCourses
                    : false,

            // الفصل الدراسي يحمل isActive إلزاميًا، أما الكلية/القسم/البرنامج فاختياري وغيابه يعني فعّال.
            isActive:
                'isActive' in item
                    ? item.isActive !== false
                    : true,

            cohortYear:
                'cohortYear' in item && item.cohortYear
                    ? String(item.cohortYear)
                    : '',

            cohortToYear:
                'cohortToYear' in item && item.cohortToYear
                    ? String(item.cohortToYear)
                    : '',

            effectiveFrom:
                'effectiveFrom' in item && item.effectiveFrom
                    ? item.effectiveFrom.slice(0, 10)
                    : '',
        });

        setError('');

        setDialogOpen(true);
    }

    function dialogTitle() {
        const action =
            editingId
                ? tr('edit')
                : tr('add');

        switch (dialogType) {
            case 'college':
                return tr('college2', { action });

            case 'department':
                return tr('department2', { action });

            case 'program':
                return tr('program2', { action });

            case 'studyPlan':
                return tr('studyPlan', { action });

            case 'level':
                return tr('level', { action });

            case 'semester':
                return tr('semester2', { action });
        }
    }

    async function saveEntity() {
        if (dialogType !== 'program' && !form.nameAr.trim()) {
            setError(
                tr('theArabicNameIsRequired'),
            );

            return;
        }

        const number =
            Number(form.number);

        if (
            (dialogType ===
                'level' ||
                dialogType ===
                'semester') &&
            (!Number.isInteger(number) ||
                number < 1)
        ) {
            setError(
                tr('theNumberMustBeAWhole'),
            );

            return;
        }

        try {
            setSaving(true);

            setError('');

            setSuccess('');

            if (
                dialogType ===
                'college'
            ) {
                if (!/^\d{2}$/.test(form.code.trim())) {
                    setError(tr('collegeCodeEnterExactlyTwoDigits'));

                    return;
                }

                if (editingId) {
                    await updateCollege(
                        editingId,
                        {
                            nameAr:
                                form.nameAr.trim(),

                            nameEn:
                                form.nameEn.trim(),

                            code:
                                form.code.trim(),

                            type:
                                form.collegeType || null,
                        },
                    );
                } else {
                    const universityId =
                        selectedCollege?.universityId ??
                        colleges[0]
                            ?.universityId;

                    if (!universityId) {
                        setError(
                            tr('theCurrentUniversityCouldNotBe'),
                        );

                        return;
                    }

                    await createCollege({
                        universityId,

                        nameAr:
                            form.nameAr.trim(),

                        nameEn:
                            form.nameEn.trim() ||
                            undefined,

                        code:
                            form.code.trim(),

                        type:
                            form.collegeType || undefined,
                    });
                }
            }

            if (
                dialogType ===
                'department'
            ) {
                if (editingId) {
                    await updateDepartment(
                        editingId,
                        {
                            nameAr:
                                form.nameAr.trim(),

                            nameEn:
                                form.nameEn.trim(),
                        },
                    );
                } else {
                    if (!selectedCollegeId) {
                        setError(
                            tr('chooseTheCollegeFirst'),
                        );

                        return;
                    }

                    await createDepartment({
                        collegeId:
                            selectedCollegeId,

                        nameAr:
                            form.nameAr.trim(),

                        nameEn:
                            form.nameEn.trim() ||
                            undefined,
                    });
                }
            }

            if (
                dialogType ===
                'program'
            ) {
                if (editingId) {
                    await updateProgram(editingId, { level: form.level });
                } else {
                    if (!selectedDepartmentId) {
                        setError(tr('chooseTheDepartmentSpecialtyFirst'));

                        return;
                    }

                    await createProgram({
                        departmentId: selectedDepartmentId,
                        level: form.level,
                    });
                }
            }

            if (
                dialogType ===
                'studyPlan'
            ) {
                if (editingId) {
                    await updateStudyPlan(
                        editingId,
                        {
                            nameAr:
                                form.nameAr.trim(),

                            nameEn:
                                form.nameEn.trim(),

                            cohortYear: form.cohortYear.trim() ? Number(form.cohortYear) : null,
                            cohortToYear: form.cohortToYear.trim() ? Number(form.cohortToYear) : null,

                            effectiveFrom: form.effectiveFrom || null,
                        },
                    );
                } else {
                    if (!selectedProgramId) {
                        setError(
                            tr('chooseTheProgramFirst'),
                        );

                        return;
                    }

                    await createStudyPlan({
                        programId:
                            selectedProgramId,

                        nameAr:
                            form.nameAr.trim(),

                        nameEn:
                            form.nameEn.trim() ||
                            undefined,

                        cohortYear: form.cohortYear.trim() ? Number(form.cohortYear) : null,
                            cohortToYear: form.cohortToYear.trim() ? Number(form.cohortToYear) : null,

                        effectiveFrom: form.effectiveFrom || null,
                    });
                }
            }

            if (
                dialogType === 'level'
            ) {
                if (editingId) {
                    await updateAcademicLevel(
                        editingId,
                        {
                            nameAr:
                                form.nameAr.trim(),

                            nameEn:
                                form.nameEn.trim(),

                            levelNumber:
                                number,
                        },
                    );
                } else {
                    if (
                        !selectedStudyPlanId
                    ) {
                        setError(
                            tr('chooseTheStudyPlanFirst'),
                        );

                        return;
                    }

                    await createAcademicLevel({
                        studyPlanId:
                            selectedStudyPlanId,

                        nameAr:
                            form.nameAr.trim(),

                        nameEn:
                            form.nameEn.trim() ||
                            undefined,

                        levelNumber:
                            number,
                    });
                }
            }

            if (
                dialogType ===
                'semester'
            ) {
                if (editingId) {
                    await updateSemester(
                        editingId,
                        {
                            nameAr:
                                form.nameAr.trim(),

                            nameEn:
                                form.nameEn.trim(),

                            semesterNumber:
                                number,


                            isActive:
                                form.isActive,
                        },
                    );
                } else {
                    if (!selectedLevelId) {
                        setError(
                            tr('chooseTheLevelFirst'),
                        );

                        return;
                    }

                    await createSemester({
                        academicYearId:
                            selectedLevelId,

                        nameAr:
                            form.nameAr.trim(),

                        nameEn:
                            form.nameEn.trim() ||
                            undefined,

                        semesterNumber:
                            number,


                        isActive:
                            form.isActive,
                    });
                }
            }

            setDialogOpen(false);

            setSuccess(
                editingId
                    ? tr('theChangesWereSavedSuccessfully')
                    : tr('addedSuccessfully'),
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


    if (loading) {
        return (
            <Box
                sx={{
                    minHeight: 450,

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
                        {tr('loadingTheAcademicStructure')}
                    </Typography>
                </Stack>
            </Box>
        );
    }

    return (
        <Box>
            <PageHeader icon={<ApartmentRoundedIcon />} tone="blue"><Box>
                <Typography
                    variant="h4"
                    sx={{
                        fontSize: {
                            xs: 25,
                            md: 30,
                        },

                        mb: 0.7,
                    }}
                >
                    {tr('academicStructure')}
                </Typography>

                <Typography
                    color="text.secondary"
                >
                    {tr('collegesDepartmentsProgramsPlansLevelsAnd')}
                </Typography>
                {isAdvisor && <Typography color="text.secondary" sx={{ mt: 1, fontSize: 13 }}>
                    {tr('youCanManageThePlansLevels')}
                </Typography>}
            </Box></PageHeader>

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

            <StructureSection
                title={tr('colleges')}
                icon={
                    <AccountBalanceRoundedIcon />
                }
                addLabel={tr('addACollege')}
                showAdd={!isAdvisor && !academicReadOnly}
                onAdd={() =>
                    openCreate('college')
                }
            >
                {colleges.map(
                    (college) => (
                        <StructureCard
                            key={college.id}
                            title={
                                tTerm(college.nameAr)
                            }
                            subtitle={
                                [college.nameEn, college.code ? tr('collegeCode', { code: college.code }) : tr('noCode'), college.type === 'THEORETICAL' ? tr('theoretical') : college.type === 'APPLIED' ? tr('applied') : tr('notClassified')].filter(Boolean).join(' • ')
                            }
                            selected={
                                college.id ===
                                selectedCollegeId
                            }
                            onClick={() =>
                                selectCollege(
                                    college.id,
                                )
                            }
                            onEdit={!isAdvisor && !academicReadOnly ? () =>
                                openEdit(
                                    'college',
                                    college,
                                ) : undefined}
                            inactive={college.isActive === false}
                            onToggleActive={!isAdvisor && !academicReadOnly ? () => void toggleActive('college', college.id, college.nameAr, college.isActive === false) : undefined}
                        />
                    ),
                )}
            </StructureSection>

            <StructureSection
                title={tr('departments')}
                icon={
                    <ApartmentRoundedIcon />
                }
                addLabel={tr('addADepartment')}
                disabledHint={tr('chooseACollegeFirstUseThe')}
                showAdd={!isAdvisor && !academicReadOnly}
                disabled={
                    !selectedCollegeId
                }
                onAdd={() =>
                    openCreate(
                        'department',
                    )
                }
            >
                {visibleDepartments.map(
                    (department) => (
                        <StructureCard
                            key={
                                department.id
                            }
                            title={
                                tTerm(department.nameAr)
                            }
                            subtitle={
                                department.nameEn
                            }
                            selected={
                                department.id ===
                                selectedDepartmentId
                            }
                            onClick={() =>
                                selectDepartment(
                                    department.id,
                                )
                            }
                            onEdit={!isAdvisor && !academicReadOnly ? () =>
                                openEdit(
                                    'department',
                                    department,
                                ) : undefined}
                            inactive={department.isActive === false}
                            onToggleActive={!isAdvisor && !academicReadOnly ? () => void toggleActive('department', department.id, department.nameAr, department.isActive === false) : undefined}
                        />
                    ),
                )}
            </StructureSection>

            <StructureSection
                title={tr('programs')}
                icon={
                    <SchoolRoundedIcon />
                }
                addLabel={tr('addAProgram')}
                disabledHint={tr('chooseTheDepartmentMajorFirstUse')}
                showAdd={!isAdvisor && !academicReadOnly}
                disabled={
                    !selectedDepartmentId
                }
                onAdd={() =>
                    openCreate('program')
                }
            >
                {visiblePrograms.map(
                    (program) => (
                        <StructureCard
                            key={program.id}
                            title={
                                tTerm(program.nameAr)
                            }
                            subtitle={
                                program.nameEn
                            }
                            selected={
                                program.id ===
                                selectedProgramId
                            }
                            onClick={() =>
                                selectProgram(
                                    program.id,
                                )
                            }
                            onEdit={!isAdvisor && !academicReadOnly ? () =>
                                openEdit(
                                    'program',
                                    program,
                                ) : undefined}
                            inactive={program.isActive === false}
                            onToggleActive={!isAdvisor && !academicReadOnly ? () => void toggleActive('program', program.id, program.nameAr, program.isActive === false) : undefined}
                        />
                    ),
                )}
            </StructureSection>

            <StructureSection
                title={tr('studyPlans')}
                icon={
                    <MenuBookRoundedIcon />
                }
                addLabel={tr('addAPlan')}
                showAdd={!academicReadOnly}
                disabledHint={tr('chooseTheProgramFirstUseThe')}
                disabled={
                    !selectedProgramId
                }
                onAdd={() =>
                    openCreate(
                        'studyPlan',
                    )
                }
            >
                {visibleStudyPlans.map(
                    (plan) => (
                        <StructureCard
                            key={plan.id}
                            title={tTerm(plan.nameAr)}
                            subtitle={
                                [
                                    plan.versionNumber ? tr('version', { versionNumber: plan.versionNumber }) : null,
                                    plan.status ? STUDY_PLAN_STATUS_LABEL[plan.status] : null,
                                    cohortRangeLabel(plan.cohortYear, plan.cohortToYear),
                                    plan.effectiveFrom ? tr('starts', { v0: plan.effectiveFrom.slice(0, 10) }) : null,
                                    plan.studentsCount ? tr('student', { count: plan.studentsCount }) : null,
                                ].filter(Boolean).join(' • ')
                            }
                            inactive={plan.status === 'SUPERSEDED'}
                            inactiveLabel={tr('oldVersion')}
                            selected={
                                plan.id ===
                                selectedStudyPlanId
                            }
                            onClick={() =>
                                selectStudyPlan(
                                    plan.id,
                                )
                            }
                            onEdit={!academicReadOnly && (plan.status === undefined || plan.status === 'DRAFT') ? () =>
                                openEdit(
                                    'studyPlan',
                                    plan,
                                ) : undefined}
                            extraActions={!isAdvisor && !academicReadOnly ? (<>
                                {plan.status === 'DRAFT' && <Button size="small" onClick={(event) => { event.stopPropagation(); navigate(`/supervisor/study-plan/${plan.id}/edit`); }}>{tr('continueCreating')}</Button>}
                                {plan.status === 'DRAFT' && <Button size="small" color="success" onClick={(event) => { event.stopPropagation(); void planAction('approve', plan.id, plan.nameAr); }}>{tr('approve')}</Button>}
                                {plan.status === 'APPROVED' && <Button size="small" color="warning" onClick={(event) => { event.stopPropagation(); void planAction('version', plan.id, plan.nameAr); }}>{tr('newVersion')}</Button>}
                            </>) : undefined}
                        />
                    ),
                )}
            </StructureSection>

            <StructureSection
                title={tr('levels')}
                addLabel={tr('addALevel')}
                showAdd={!academicReadOnly}
                disabledHint={tr('chooseTheStudyPlanFirstUse')}
                disabled={
                    !selectedStudyPlanId
                }
                onAdd={() =>
                    openCreate('level')
                }
            >
                {visibleLevels.map(
                    (level) => (
                        <StructureCard
                            key={level.id}
                            title={
                                tTerm(level.nameAr)
                            }
                            subtitle={tr('level2', { levelNumber: level.levelNumber })}
                            selected={
                                level.id ===
                                selectedLevelId
                            }
                            onClick={() =>
                                setSelectedLevelId(
                                    level.id,
                                )
                            }
                            onEdit={academicReadOnly ? undefined : () =>
                                openEdit(
                                    'level',
                                    level,
                                )
                            }
                        />
                    ),
                )}
            </StructureSection>

            <StructureSection
                title={tr('semesters')}
                addLabel={tr('addASemester')}
                showAdd={!academicReadOnly}
                disabledHint={tr('chooseTheLevelFirstUseThe')}
                disabled={
                    !selectedLevelId
                }
                onAdd={() =>
                    openCreate(
                        'semester',
                    )
                }
            >
                {visibleSemesters.map(
                    (semester) => (
                        <StructureCard
                            key={
                                semester.id
                            }
                            title={
                                tTerm(semester.nameAr)
                            }
                            subtitle={tr('semester3', { semesterNumber: semester.semesterNumber, v1: semester.requireMandatoryCourses
                                    ? ` ${tr('mandatoryCoursesAreRequired')}`
                                    : '', v2: semester.isActive
                                    ? ''
                                    : ` ${tr('notActive')}` })}
                            onEdit={academicReadOnly ? undefined : () =>
                                openEdit(
                                    'semester',
                                    semester,
                                )
                            }
                        />
                    ),
                )}
            </StructureSection>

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
                    {dialogTitle()}
                </DialogTitle>

                <DialogContent dividers>
                    <Stack spacing={2}>
                        {dialogType === 'program' && (
                            <TextField
                                select
                                label={tr('programType')}
                                value={form.level}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        level: event.target.value as ProgramLevel,
                                    }))
                                }
                                required
                                fullWidth
                            >
                                {PROGRAM_LEVEL_OPTIONS.map((option) => (
                                    <MenuItem key={option.value} value={option.value}>
                                        {option.label}
                                    </MenuItem>
                                ))}
                            </TextField>
                        )}

                        {dialogType !== 'program' && dialogType !== 'semester' && (<>
                        <TextField
                            label={tr('nameInArabic')}
                            value={form.nameAr}
                            onChange={(event) =>
                                setForm(
                                    (current) => ({
                                        ...current,

                                        nameAr:
                                            event.target
                                                .value,
                                    }),
                                )
                            }
                            required
                            fullWidth
                        />

                        <TextField
                            label={tr('nameInEnglish')}
                            value={form.nameEn}
                            onChange={(event) =>
                                setForm(
                                    (current) => ({
                                        ...current,

                                        nameEn:
                                            event.target
                                                .value,
                                    }),
                                )
                            }
                            fullWidth
                        />
                        </>)}

                        {dialogType === 'college' && (
                            <TextField
                                select
                                label={tr('collegeClassification')}
                                value={form.collegeType}
                                onChange={(event) => setForm((current) => ({ ...current, collegeType: event.target.value as CollegeType | '' }))}
                                fullWidth
                                helperText={tr('theoreticalPassAt50OrApplied')}
                            >
                                <MenuItem value="">{tr('notClassified')}</MenuItem>
                                {COLLEGE_TYPE_OPTIONS.map((option) => (
                                    <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
                                ))}
                            </TextField>
                        )}

                        {dialogType === 'college' && (
                            <TextField
                                label={tr('collegeCodeTwoDigits')}
                                value={form.code}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        code: event.target.value.replace(/\D/g, '').slice(0, 2),
                                    }))
                                }
                                required
                                fullWidth
                                helperText={tr('partOfTheUniversityIdYear')}
                                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 2 } }}
                            />
                        )}

                        {dialogType === 'studyPlan' && (<>
                            <TextField
                                label={tr('fromCohortAdmissionYearOptional')}
                                value={form.cohortYear}
                                onChange={(event) => setForm((current) => ({ ...current, cohortYear: event.target.value.replace(/\D/g, '').slice(0, 4) }))}
                                fullWidth
                                helperText={tr('example2023TheFirstCohortThe')}
                                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
                            />
                            <TextField
                                label={tr('toCohortOptional')}
                                value={form.cohortToYear}
                                onChange={(event) => setForm((current) => ({ ...current, cohortToYear: event.target.value.replace(/\D/g, '').slice(0, 4) }))}
                                fullWidth
                                disabled={!form.cohortYear}
                                helperText={tr('leaveItEmptyIfThePlan')}
                                slotProps={{ htmlInput: { inputMode: 'numeric', maxLength: 4 } }}
                            />
                            <TextField
                                type="date"
                                label={tr('startDateOptional')}
                                value={form.effectiveFrom}
                                onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))}
                                fullWidth
                                slotProps={{ inputLabel: { shrink: true } }}
                                helperText={tr('theNewPlanIsSavedAs')}
                            />
                        </>)}

                        {dialogType === 'level' && (
                                <TextField
                                    label={tr('levelNumber')}
                                    type="number"
                                    value={
                                        form.number
                                    }
                                    onChange={(
                                        event,
                                    ) =>
                                        setForm(
                                            (
                                                current,
                                            ) => ({
                                                ...current,

                                                number:
                                                    event
                                                        .target
                                                        .value,
                                            }),
                                        )
                                    }
                                    fullWidth
                                />
                            )}

                        {dialogType === 'semester' && (() => {
                            const known = SEMESTER_OPTIONS.find((option) => option.ar === form.nameAr.trim());
                            const options = known || !form.nameAr.trim() ? SEMESTER_OPTIONS : [...SEMESTER_OPTIONS, { number: form.number, ar: form.nameAr.trim(), en: form.nameEn }];
                            const mandatory = form.number === '1' || form.number === '2';
                            return (<>
                                <TextField
                                    select
                                    required
                                    label={tr('semesterName')}
                                    value={known || form.nameAr.trim() ? form.nameAr.trim() : ''}
                                    onChange={(event) => {
                                        const option = options.find((item) => item.ar === event.target.value);
                                        if (option) setForm((current) => ({ ...current, nameAr: option.ar, nameEn: option.en, number: option.number }));
                                    }}
                                    helperText={tr('theSemesterTypeIsSetAutomatically')}
                                    fullWidth
                                >
                                    {options.map((option) => <MenuItem key={option.ar} value={option.ar}>{tTerm(option.ar)}</MenuItem>)}
                                </TextField>
                                <TextField
                                    label={tr('semesterType')}
                                    value={form.nameAr.trim() ? (mandatory ? tr('required') : tr('elective')) : ''}
                                    disabled
                                    fullWidth
                                    slotProps={{ input: { readOnly: true } }}
                                    sx={{ '& .MuiInputBase-root': { bgcolor: 'action.hover' } }}
                                />
                            </>);
                        })()}

                        {dialogType ===
                            'semester' && (
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={
                                                form.isActive
                                            }
                                            onChange={(
                                                event,
                                            ) =>
                                                setForm(
                                                    (
                                                        current,
                                                    ) => ({
                                                        ...current,

                                                        isActive:
                                                            event
                                                                .target
                                                                .checked,
                                                    }),
                                                )
                                            }
                                        />
                                    }
                                    label={tr('theSemesterIsActiveOpenFor')}
                                />
                            )}
                    </Stack>
                </DialogContent>

                <DialogActions>
                    <Button
                        disabled={saving}
                        onClick={() =>
                            setDialogOpen(false)
                        }
                    >
                        {tc('cancel')}
                    </Button>

                    <Button
                        variant="contained"
                        disabled={saving}
                        onClick={() =>
                            void saveEntity()
                        }
                    >
                        {saving
                            ? tr('saving')
                            : tc('save')}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}

interface StructureSectionProps {
    title: string;

    icon?: React.ReactNode;

    addLabel: string;

    disabled?: boolean;

    // يظهر تحت العنوان عندما يكون زر الإضافة معطّلاً ليشرح السبب
    disabledHint?: string;

    showAdd?: boolean;

    onAdd: () => void;

    children: React.ReactNode;
}

function StructureSection({
    title,
    icon,
    addLabel,
    disabled,
    disabledHint,
    showAdd = true,
    onAdd,
    children,
}: StructureSectionProps) {
    return (
        <Card sx={{ mb: 2 }}>
            <CardContent
                sx={{
                    p: '20px !important',
                }}
            >
                <Stack
                    direction="row"
                    sx={{
                        justifyContent:
                            'space-between',

                        alignItems: 'center',

                        mb: 2,
                    }}
                >
                    <Stack
                        direction="row"
                        spacing={1}
                        sx={{
                            alignItems: 'center',
                        }}
                    >
                        {icon}

                        <Typography
                            variant="h6"
                            sx={{
                                fontWeight: 700,
                            }}
                        >
                            {title}
                        </Typography>
                    </Stack>

                    {showAdd && <Button
                        size="small"
                        variant="outlined"
                        startIcon={
                            <AddRoundedIcon />
                        }
                        disabled={disabled}
                        onClick={onAdd}
                    >
                        {addLabel}
                    </Button>}
                </Stack>

                {showAdd && disabled && disabledHint && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                        {disabledHint}
                    </Alert>
                )}

                <Box
                    sx={{
                        display: 'grid',

                        gridTemplateColumns: {
                            xs: '1fr',

                            sm: 'repeat(2, minmax(0, 1fr))',

                            lg: 'repeat(3, minmax(0, 1fr))',
                        },

                        gap: 1.5,
                    }}
                >
                    {children}
                </Box>
            </CardContent>
        </Card>
    );
}

interface StructureCardProps {
    title: string;

    subtitle?: string | null;

    selected?: boolean;

    onClick?: () => void;

    onEdit?: () => void;

    // معطّلة؟ (تظهر شارة، ويظهر زر التفعيل بدل التعطيل)
    inactive?: boolean;

    onToggleActive?: () => void;

    extraActions?: React.ReactNode;

    // نص الشارة عند "inactive" (الافتراضي «معطّلة»؛ الإصدار القديم من الخطة «إصدار قديم»).
    inactiveLabel?: string;
}

function StructureCard({
    title,
    subtitle,
    selected,
    onClick,
    onEdit,
    inactive,
    onToggleActive,
    extraActions,
    inactiveLabel,
}: StructureCardProps) {
    return (
        <Box
            onClick={onClick}
            sx={{
                p: 1.7,

                border: '1px solid',

                borderColor: selected
                    ? 'primary.main'
                    : 'divider',

                borderRadius: 2,

                cursor: onClick
                    ? 'pointer'
                    : 'default',

                bgcolor: selected
                    ? 'action.selected'
                    : 'transparent',

                transition:
                    '150ms ease',
            }}
        >
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    justifyContent:
                        'space-between',

                    alignItems:
                        'flex-start',
                }}
            >
                <Box
                    sx={{
                        minWidth: 0,
                    }}
                >
                    <Typography
                        sx={{
                            fontWeight: 700,
                            opacity: inactive ? 0.55 : 1,
                        }}
                    >
                        {title}
                        {inactive && <Chip size="small" label={inactiveLabel ?? tr('inactive')} sx={{ ms: 1 }} />}
                    </Typography>

                    {subtitle && (
                        <Typography
                            color="text.secondary"
                            sx={{
                                fontSize: 12,
                                mt: 0.4,
                            }}
                        >
                            {subtitle}
                        </Typography>
                    )}
                </Box>

                <Stack direction="row" spacing={1}>
                    {extraActions}
                    {onEdit && <Button size="small" startIcon={<EditOutlinedIcon />} onClick={(event) => { event.stopPropagation(); onEdit(); }}>
                        {tr('edit')}
                    </Button>}
                    {onToggleActive && <Button size="small" color={inactive ? 'success' : 'warning'} onClick={(event) => { event.stopPropagation(); onToggleActive(); }}>
                        {inactive ? tr('activate') : tr('deactivate')}
                    </Button>}
                </Stack>
            </Stack>
        </Box>
    );
}
