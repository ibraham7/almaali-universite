import { tr } from './i18n';
import { ARROW, joinList, tTerm } from '../../i18n';
import { Box, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { type PlanStructure } from '../../api/studyPlan';
import { CategoryChip, RequirementChip } from './planColors';
import { shownCode } from '../../api/courseCode';

// جداول هيكل الخطة (مستوى ← فصل ← مقررات بنوع المتطلب والساعات والمتطلبات السابقة). للمراجعة والعرض فقط.
export default function PlanStructureTables({ structure }: { structure: PlanStructure }) {
  const groups = [
    ...(structure.unplaced.length ? [{ id: 'unplaced', title: tr('notPlacedCourses'), credits: structure.unplaced.reduce((sum, course) => sum + course.credits, 0), min: null, courses: structure.unplaced }] : []),
    ...structure.levels.flatMap((level) => level.semesters.map((semester) => ({ id: semester.id, title: `${tTerm(level.nameAr)} ${ARROW} ${tTerm(semester.nameAr)}`, credits: semester.credits, min: semester.minCredits, courses: semester.courses }))),
  ];
  return (
    <>
      {groups.map((semester) => (
        <Box key={semester.id} sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 700, mb: 0.5 }}>{semester.title} <Typography component="span" color="text.secondary">{tr('hour2', { count: semester.credits })}</Typography>{!!semester.min && semester.credits < semester.min && <Typography component="span" color="error"> · {tr('minimumOfSemester', { min: semester.min })}</Typography>}</Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead><TableRow><TableCell>{tr('code')}</TableCell><TableCell>{tr('course2')}</TableCell><TableCell>{tr('requirementType')}</TableCell><TableCell>{tr('mandatoryElective')}</TableCell><TableCell>{tr('hours')}</TableCell><TableCell>{tr('prerequisites2')}</TableCell></TableRow></TableHead>
              <TableBody>
                {semester.courses.map((course) => (
                  <TableRow key={course.id}>
                    <TableCell>{shownCode(course.code) || '—'}</TableCell><TableCell>{tTerm(course.nameAr)}</TableCell>
                    <TableCell><CategoryChip category={course.category} /></TableCell>
                    <TableCell><RequirementChip requirement={course.requirement} /></TableCell>
                    <TableCell>{course.credits}</TableCell>
                    <TableCell>{course.prerequisites.length ? joinList(course.prerequisites.map((item) => tTerm(item.nameAr))) : '—'}</TableCell>
                  </TableRow>
                ))}
                {semester.courses.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ color: 'text.secondary' }}>{tr('noCourses2')}</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      ))}
    </>
  );
}
