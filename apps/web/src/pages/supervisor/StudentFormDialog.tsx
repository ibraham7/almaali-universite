import { tr } from './i18n';
import { joinList, tTerm, tc } from '../../i18n';
import { useEffect, useState } from 'react';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, TextField, Typography } from '@mui/material';
import Alert from '../../components/FeedbackAlert';
import ReasonDialog from '../../components/ReasonDialog';
import axios from 'axios';
import {
  getColleges, getDepartments, getPrograms, getStudyPlans, getAcademicLevels, getSemesters, selectableStructure, assignablePlans,
  type College, type Department, type Program, type StudyPlan, type AcademicLevel, type Semester,
} from '../../api/academicStructure';
import { createStudent, updateStudent, getStudentAdvisors, type StudentInput, type StudentListItem } from '../../api/students';
import { normalizeStudentDigits, STUDENT_BIRTH_PLACES, STUDENT_NATIONALITIES, STUDENT_OTHER_OPTION } from '../../constants/student-options';

type Catalog = {
  colleges: College[];
  departments: Department[];
  programs: Program[];
  plans: StudyPlan[];
  years: AcademicLevel[];
  semesters: Semester[];
  advisors: Array<{ id: string; email: string }>;
};

const empty: StudentInput = { universityId: '', firstName: '', familyName: '' };

type StudentFieldErrors = Partial<Record<keyof StudentInput, string>>;

function validateStudentField(key: keyof StudentInput, value: string): string {
  const normalized = value.trim();
  if (!normalized) return '';
  const nameFields: Array<keyof StudentInput> = ['firstName', 'middleName', 'familyName', 'motherName', 'englishName'];
  const namePattern = /^[\p{L}\p{M}]+(?:\s+[\p{L}\p{M}]+)*$/u;
  if (nameFields.includes(key) && !namePattern.test(normalized)) {
    const labels: Partial<Record<keyof StudentInput, string>> = {
      firstName: tr('firstName'), middleName: tr('fathersName'), familyName: tr('familyName'),
      motherName: tr('mothersName'), englishName: tr('nameInEnglish'),
    };
    return tr('mustContainLettersOnly', { v0: labels[key] });
  }
  if (key === 'nationalId' || key === 'applicationNumber') {
    if (!/^[0-9٠-٩۰-۹]+$/.test(normalized)) return key === 'nationalId'
      ? tr('theNationalIdNumberMustContain')
      : tr('theSubscriptionNumberMustContainDigits');
    if (key === 'nationalId' && normalizeStudentDigits(normalized).length !== 11)
      return tr('theNationalIdNumberMustBe');
  }
  if (key === 'phone' && !/^09\d{8}$/.test(normalizeStudentDigits(normalized)))
    return tr('enterALocalSyrianNumberOf');
  if (key === 'nationality' && !namePattern.test(normalized))
    return tr('theNationalityMustContainLettersOnly');
  if (key === 'birthPlace' && !/^[\p{L}\p{M}\d]+(?:[\s,.'\u2019()/-]+[\p{L}\p{M}\d]+)*$/u.test(normalized))
    return tr('enterThePlaceOfBirthIn');
  return '';
}
// i18n-data: قيم محفوظة تُعرض عبر tTerm.
const GENDERS = ['ذكر', 'أنثى'];

function initialValues(student: StudentListItem | null): StudentInput {
  if (!student) return { ...empty };
  const rawGender = student.gender?.trim().toLocaleLowerCase();
  // i18n-data-start: قيم محفوظة.
  const gender = ['ذكر', 'male', 'm'].includes(rawGender ?? '') ? 'ذكر'
    : ['أنثى', 'انثى', 'female', 'f'].includes(rawGender ?? '') ? 'أنثى' : '';
  // i18n-data-end
  return {
    universityId: student.universityId, firstName: student.firstName, familyName: student.familyName, meritNumber: student.meritNumber,
    middleName: student.middleName, motherName: student.motherName, nationalId: student.nationalId,
    applicationNumber: student.applicationNumber, birthPlace: student.birthPlace,
    englishName: student.englishName, gender,
    dateOfBirth: student.dateOfBirth?.slice(0, 10), nationality: student.nationality,
    idOrPassport: student.idOrPassport, universityEmail: student.universityEmail, phone: student.phone,
    collegeId: student.collegeId, departmentId: student.departmentId,
    programId: student.programId, studyPlanId: student.studyPlanId,
    academicYearId: student.academicYearId, semesterId: student.semesterId,
    advisorId: student.advisorId, admissionDate: student.admissionDate?.slice(0, 10),
  };
}

export default function StudentFormDialog({ open, student, onClose, onSaved }: {
  open: boolean;
  student: StudentListItem | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<StudentInput>({ ...empty });
  const [fieldErrors, setFieldErrors] = useState<StudentFieldErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const [birthPlaceOtherSelected, setBirthPlaceOtherSelected] = useState(false);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [aboveLevel, setAboveLevel] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(initialValues(student));
    setFieldErrors({});
    setSubmitted(false);
    setBirthPlaceOtherSelected(Boolean(student?.birthPlace && !STUDENT_BIRTH_PLACES.slice(0, -1).includes(student.birthPlace)));
    setError('');
    let active = true;
    Promise.all([
      getColleges(), getDepartments(), getPrograms(), getStudyPlans(),
      getAcademicLevels(), getSemesters(), getStudentAdvisors(),
    ]).then(([colleges, departments, programs, plans, years, semesters, advisors]) => {
      // المعطّلة لا تُعرض للاختيار، ما عدا القيم الحالية للطالب المعدَّل حتى لا تختفي من نموذجه.
      const open = selectableStructure(colleges, departments, programs, [student?.collegeId, student?.departmentId, student?.programId]);
      if (active) setCatalog({ colleges: open.colleges, departments: open.departments, programs: open.programs, plans: assignablePlans(plans, student?.studyPlanId), years, semesters, advisors });
    }).catch(() => { if (active) setError(tr('theAcademicOptionsCouldNotBe')); });
    return () => { active = false; };
  }, [open, student]);

  function field(key: keyof StudentInput, label: string, required = false, type = 'text') {
    const numericField = key === 'nationalId' || key === 'applicationNumber' || key === 'phone';
    const helperText = ['firstName', 'middleName', 'familyName', 'motherName', 'englishName'].includes(key)
      ? tr('lettersAndSpacesOnly')
      : key === 'nationalId' ? tr('n11DigitsArabicOrEnglishDigits')
        : key === 'phone' ? tr('optionalALocalSyrianNumberOf')
          : numericField ? tr('digitsOnlyArabicOrEnglishDigits') : undefined;
    const value = String(form[key] ?? '');
    const validationError = fieldErrors[key] || (submitted && required && !value.trim() ? tr('isRequired', { label }) : '');
    return <TextField key={key} label={label} required={required} type={key === 'phone' ? 'tel' : type} fullWidth
      error={Boolean(validationError)}
      helperText={validationError ? <>{helperText && <span>{helperText}</span>}<Typography component="span" color="error" sx={{ display: 'block' }}>{validationError}</Typography></> : helperText}
      value={value}
      onChange={(event) => {
        const nextValue = event.target.value;
        setForm((current) => ({ ...current, [key]: nextValue }));
        setFieldErrors((current) => ({ ...current, [key]: validateStudentField(key, nextValue) }));
      }}
      slotProps={{ ...(type === 'date' ? { inputLabel: { shrink: true } } : {}),
        ...(numericField ? { htmlInput: { inputMode: 'numeric', pattern: '[0-9٠-٩۰-۹]+', ...(key === 'nationalId' ? { maxLength: 11 } : key === 'phone' ? { maxLength: 10 } : {}) } } : {}) }} />;
  }

  function controlledList(key: 'nationality' | 'birthPlace', label: string, options: string[]) {
    const value = form[key] ?? '';
    const isKnown = options.slice(0, -1).includes(value);
    const otherSelected = key === 'birthPlace' ? birthPlaceOtherSelected : !isKnown;
    const selectedValue = isKnown ? value : otherSelected ? STUDENT_OTHER_OPTION : '';
    const validationError = fieldErrors[key] || '';
    return <Box key={key} sx={{ display: 'grid', gap: 2 }}>
      <TextField select label={label} fullWidth value={selectedValue}
        onChange={(event) => {
          const selected = event.target.value;
          if (key === 'birthPlace') {
            const chooseOther = selected === STUDENT_OTHER_OPTION;
            setBirthPlaceOtherSelected(chooseOther);
            setForm((current) => ({ ...current, [key]: chooseOther ? '' : selected }));
          } else {
            setForm((current) => ({ ...current, [key]: selected === STUDENT_OTHER_OPTION ? '' : selected }));
          }
          setFieldErrors((current) => ({ ...current, [key]: '' }));
        }}>
        {key === 'birthPlace' && <MenuItem value="">{tr('notSpecifiedToBeCompletedLater')}</MenuItem>}
        {options.slice(0, -1).map((option) => <MenuItem key={option} value={option}>{tTerm(option)}</MenuItem>)}
        <MenuItem value={STUDENT_OTHER_OPTION}>{tTerm(options.at(-1)!)}</MenuItem>
      </TextField>
      {otherSelected && <TextField key={`${key}-other`} label={key === 'nationality' ? tr('otherNationality') : tr('otherPlaceOfBirth')}
        fullWidth value={value}
        error={Boolean(validationError)}
        helperText={validationError || tr('chooseFromTheListIfThe')}
        onChange={(event) => {
          const nextValue = event.target.value;
          setForm((current) => ({ ...current, [key]: nextValue }));
          setFieldErrors((current) => ({ ...current, [key]: validateStudentField(key, nextValue) }));
        }} />}
    </Box>;
  }

  function select(key: keyof StudentInput, label: string, options: Array<{ id: string; nameAr?: string; email?: string }>, clear: Array<keyof StudentInput> = [], required = false) {
    const missing = required && submitted && !String(form[key] ?? '').trim();
    return <TextField select key={key} label={label} required={required} fullWidth value={form[key] ?? ''}
      error={Boolean(missing)} helperText={missing ? tr('isRequired', { label }) : undefined}
      onChange={(event) => setForm((current) => {
        const next: StudentInput = { ...current, [key]: event.target.value || null };
        clear.forEach((dependent) => { next[dependent] = ''; });
        return next;
      })}>
      {!required && <MenuItem value="">{tr('notSpecified')}</MenuItem>}
      {options.map((option) => <MenuItem key={option.id} value={option.id}>{tTerm(option.nameAr) ?? option.email}</MenuItem>)}
    </TextField>;
  }

  async function save(levelReason?: string) {
    setSubmitted(true);
    setError('');
    const requiredKeys: Array<keyof StudentInput> = [
      'universityId', 'firstName', 'middleName', 'motherName', 'applicationNumber',
    ];
    const validationKeys: Array<keyof StudentInput> = [
      ...requiredKeys, 'familyName', 'nationalId', 'birthPlace', 'englishName', 'phone', 'nationality',
    ];
    const nextErrors: StudentFieldErrors = {};
    for (const key of validationKeys) {
      const value = String(form[key] ?? '');
      const label: Partial<Record<keyof StudentInput, string>> = {
        universityId: tr('universityId'), firstName: tr('firstName'), middleName: tr('fathersName'),
        familyName: tr('familyName'), motherName: tr('mothersName'), nationalId: tr('nationalIdNumber'),
        applicationNumber: tr('subscriptionNumber'), birthPlace: birthPlaceOtherSelected ? tr('otherPlaceOfBirth') : tr('placeOfBirth'),
        englishName: tr('nameInEnglish'), phone: tr('phoneNumber'), nationality: tr('nationality'),
      };
      if (requiredKeys.includes(key) && !value.trim()) nextErrors[key] = tr('isRequired2', { v0: label[key] });
      else {
        const message = validateStudentField(key, value);
        if (message) nextErrors[key] = message;
      }
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setBusy(true);
    try {
      const payload: StudentInput = { ...form,
        universityEmail: form.universityEmail?.trim() || null,
        dateOfBirth: form.dateOfBirth || null,
        admissionDate: form.admissionDate || null,
        ...(levelReason && { levelReason }),
      };
      if (student) await updateStudent(student.id, payload);
      else await createStudent(payload);
      setAboveLevel('');
      onSaved();
      onClose();
    } catch (cause) {
      if (axios.isAxiosError(cause) && cause.response?.data?.code === 'LEVEL_ABOVE') { setAboveLevel(cause.response.data.message); return; }
      setAboveLevel('');
      const message = axios.isAxiosError(cause) ? cause.response?.data?.message : null;
      setError(cause && axios.isAxiosError(cause) && cause.response?.status === 409
        ? tr('theUniversityIdIsAlreadyRegistered')
        : Array.isArray(message) ? joinList(message) : typeof message === 'string' ? message : tr('theStudentsDataCouldNotBe'));
    } finally { setBusy(false); }
  }

  const fields = [
    field('universityId', tr('universityId'), true), field('firstName', tr('firstName'), true),
    field('middleName', tr('fathersName'), true), field('familyName', tr('familyName')),
    field('motherName', tr('mothersName'), true), field('nationalId', tr('nationalIdNumber')),
    field('applicationNumber', tr('subscriptionNumber'), true),
    field('meritNumber', tr('meritNumberMinistryNumber')),
    field('englishName', tr('nameInEnglish')),
    <TextField select key="gender" label={tr('gender')} fullWidth value={form.gender ?? ''}
      onChange={(event) => setForm((current) => ({ ...current, gender: event.target.value || null }))}>
      <MenuItem value="">{tr('notSpecified')}</MenuItem>{GENDERS.map((g) => <MenuItem key={g} value={g}>{tTerm(g)}</MenuItem>)}
    </TextField>,
    field('dateOfBirth', tr('dateOfBirth'), false, 'date'), controlledList('nationality', tr('nationality'), STUDENT_NATIONALITIES),
    field('idOrPassport', tr('idOrPassportNumber')), field('universityEmail', tr('universityEmail'), false, 'email'),
    field('phone', tr('phoneNumber')),
    field('admissionDate', tr('admissionDate'), false, 'date'),
  ];
  const academic = catalog ? [
    select('collegeId', tr('college'), catalog.colleges, ['departmentId', 'programId', 'studyPlanId', 'academicYearId', 'semesterId']),
    select('departmentId', tr('departmentMajor'), catalog.departments.filter((item) => item.collegeId === form.collegeId), ['programId', 'studyPlanId', 'academicYearId', 'semesterId']),
    select('programId', tr('programBachelorsDiploma'), catalog.programs.filter((item) => form.departmentId
      ? item.departmentId === form.departmentId
      : !item.departmentId && item.collegeId === form.collegeId), ['studyPlanId', 'academicYearId', 'semesterId'], true),
    select('studyPlanId', tr('studyPlan2'), catalog.plans.filter((item) => item.programId === form.programId), ['academicYearId', 'semesterId']),
    select('academicYearId', tr('academicLevel'), catalog.years.filter((item) => item.studyPlanId === form.studyPlanId), ['semesterId']),
    select('semesterId', tr('semester4'), catalog.semesters.filter((item) => item.academicYearId === form.academicYearId), []),
    select('advisorId', tc('academicAdvisor'), catalog.advisors),
  ] : [];

  const studentFields = fields.map((item, index) => index === 7
    ? controlledList('birthPlace', tr('placeOfBirth'), STUDENT_BIRTH_PLACES)
    : item);

  return <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
    <DialogTitle>{student ? tr('editTheStudentsData') : tr('addAStudent')}</DialogTitle>
    <DialogContent dividers>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Typography color="text.secondary" sx={{ mb: 2 }}>{tr('enterTheApprovedDataInThe')}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 2 }}>
        {studentFields}
        {catalog ? academic : <CircularProgress size={24} />}
      </Box>
    </DialogContent>
    <DialogActions sx={{ p: 2 }}>
      <Button onClick={onClose} disabled={busy}>{tc('cancel')}</Button>
      <Button variant="contained" onClick={() => void save()} disabled={busy || !catalog}>
        {busy ? tr('saving2') : tc('save')}
      </Button>
    </DialogActions>
    {aboveLevel && <ReasonDialog title={tr('levelAboveHoursTitle')} message={aboveLevel} saving={busy} submitLabel={tr('saveAsAnException')} onClose={() => setAboveLevel('')} onSubmit={(reason) => void save(reason)} />}
  </Dialog>;
}
