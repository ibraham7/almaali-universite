import { tTerm } from '../../i18n';
import { tr } from './i18n';
import { useMemo, useState } from 'react';
import { MenuItem, TextField } from '@mui/material';
import { PROGRAM_LEVEL_OPTIONS, type College, type Department, type Program } from '../../api/academicStructure';
import type { AcademicScope } from '../../api/academicSettings';
import { COLLEGE_TYPE_LABEL, SCOPE_LABEL } from './scopeLabels';

const DIRECT = '__direct__'; // برامج تتبع الكلية مباشرة بلا قسم

const programCollege = (p: Program) => p.collegeId ?? p.department?.collegeId ?? '';
const programDepartment = (p: Program) => p.departmentId ?? p.department?.id ?? '';
const programLabel = (p: Program) => {
  const level = PROGRAM_LEVEL_OPTIONS.find((l) => l.value === p.level)?.label;
  return level && !p.nameAr.includes(level) ? `${p.nameAr} (${level})` : p.nameAr;
};

// اختيار النطاق متسلسلاً: النطاق ← الكلية ← القسم (إن كان للكلية أقسام) ← البرنامج.
// القيمة النهائية scopeId هي معرّف الكلية (نطاق كلية) أو معرّف البرنامج (نطاق برنامج).
export default function ScopePicker({ colleges, departments, programs, scope, scopeId, onChange, size, scopeLabel = tr('scopeOfApplication'), minWidth }: {
  colleges: College[]; departments: Department[]; programs: Program[];
  scope: AcademicScope; scopeId: string; onChange: (scope: AcademicScope, scopeId: string) => void;
  size?: 'small'; scopeLabel?: string; minWidth?: number;
}) {
  // ما اختاره المستخدم يدوياً؛ وإن لم يختر شيئاً نشتق الكلية والقسم من القيمة القادمة (مثلاً البرنامج المحدد مسبقاً).
  const [pickedCollege, setCollegeId] = useState<string | null>(null);
  const [pickedDepartment, setDepartmentId] = useState<string | null>(null);
  const selectedProgram = scope === 'PROGRAM' && scopeId ? programs.find((p) => p.id === scopeId) : undefined;
  const collegeId = pickedCollege ?? (scope === 'COLLEGE' ? scopeId : selectedProgram ? programCollege(selectedProgram) : '');
  const departmentId = pickedDepartment ?? (selectedProgram ? programDepartment(selectedProgram) || DIRECT : '');

  const collegeDepartments = useMemo(() => departments.filter((d) => d.collegeId === collegeId), [departments, collegeId]);
  const collegePrograms = useMemo(() => programs.filter((p) => programCollege(p) === collegeId), [programs, collegeId]);
  const hasDirect = collegePrograms.some((p) => !programDepartment(p));
  const showDepartment = scope === 'PROGRAM' && !!collegeId && collegeDepartments.length > 0;
  const needsDepartmentChoice = showDepartment && !departmentId;
  const visiblePrograms = !collegeId ? [] : !showDepartment ? collegePrograms
    : departmentId === DIRECT ? collegePrograms.filter((p) => !programDepartment(p))
    : departmentId ? collegePrograms.filter((p) => programDepartment(p) === departmentId) : [];

  return (
    <>
      <TextField select size={size} label={scopeLabel} value={scope} sx={minWidth ? { minWidth } : undefined}
        onChange={(e) => { setCollegeId(null); setDepartmentId(null); onChange(e.target.value as AcademicScope, ''); }}>
        {(Object.keys(SCOPE_LABEL) as AcademicScope[]).map((s) => <MenuItem key={s} value={s}>{SCOPE_LABEL[s]}</MenuItem>)}
      </TextField>
      {scope === 'COLLEGE_TYPE' && (
        <TextField select size={size} label={tr('collegeClassification')} value={scopeId} sx={minWidth ? { minWidth } : undefined} onChange={(e) => onChange('COLLEGE_TYPE', e.target.value)}>
          {Object.entries(COLLEGE_TYPE_LABEL).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
        </TextField>
      )}
      {(scope === 'COLLEGE' || scope === 'PROGRAM') && (
        <TextField select size={size} label={tr('college')} value={collegeId} sx={minWidth ? { minWidth } : undefined}
          onChange={(e) => { setCollegeId(e.target.value); setDepartmentId(null); onChange(scope, scope === 'COLLEGE' ? e.target.value : ''); }}>
          {colleges.map((c) => <MenuItem key={c.id} value={c.id}>{tTerm(c.nameAr)}</MenuItem>)}
        </TextField>
      )}
      {showDepartment && (
        <TextField select size={size} label={tr('department')} value={departmentId} sx={minWidth ? { minWidth } : undefined}
          onChange={(e) => { setDepartmentId(e.target.value); onChange('PROGRAM', ''); }}>
          {collegeDepartments.map((d) => <MenuItem key={d.id} value={d.id}>{tTerm(d.nameAr)}</MenuItem>)}
          {hasDirect && <MenuItem value={DIRECT}>{tr('programsDirectlyUnderTheCollegeNo')}</MenuItem>}
        </TextField>
      )}
      {scope === 'PROGRAM' && !!collegeId && !needsDepartmentChoice && (
        <TextField select size={size} label={tr('program')} value={scopeId} sx={minWidth ? { minWidth } : undefined}
          onChange={(e) => onChange('PROGRAM', e.target.value)}
          helperText={visiblePrograms.length === 0 ? tr('thereAreNoProgramsHere') : undefined}>
          {visiblePrograms.map((p) => <MenuItem key={p.id} value={p.id}>{programLabel(p)}</MenuItem>)}
        </TextField>
      )}
    </>
  );
}
