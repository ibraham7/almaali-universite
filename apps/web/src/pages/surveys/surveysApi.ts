import { tr } from './i18n';
import type { Tint } from '../hr-admin/hrApi';
export interface SurveyRow { id: string; title: string; intro: string | null; kind: string; audience: string; collegeId: string | null; college: string | null; opensOn: string | null; closesOn: string | null; status: string; open: boolean; questions: number; responses: number; canManage: boolean; canResults: boolean }
export interface SurveyList { canCreate: boolean; colleges: Array<{ id: string; nameAr: string }>; rows: SurveyRow[] }
export interface Question { id?: string; type: string; text: string; options: string[]; required: boolean }
export interface Draft { id?: string; title: string; intro: string; kind: string; audience: string; collegeId: string; opensOn: string; closesOn: string; questions: Question[] }
export interface QSummary { id: string; text: string; type: string; count: number; average?: number | null; bars?: Array<{ label: string; count: number }>; texts?: string[] }
export interface Results { title: string; kind: string; min: number; responses: number; invited: number | null; summary: QSummary[] | null; sections: Array<{ id: string; course: string; section: string; teacher: string | null; responses: number; average: number | null; summary: QSummary[] | null }> }
export interface MySurvey { id: string; title: string; intro: string | null; closesOn: string | null; targets: Array<{ target: string; label: string | null; done: boolean }>; questions: Array<Question & { id: string }> }
export const KIND: Record<string, string> = { GENERAL: tr('generalSurvey'), COURSE: tr('courseAndInstructorEvaluation') };
export const AUDIENCE: Record<string, string> = { STUDENTS: tr('students'), STAFF: tr('staffAndInstructors'), ALL: tr('everyone') };
export const QTYPE: Record<string, string> = { RATING: tr('ratingFrom1To5'), YESNO: tr('yesOrNo'), CHOICE: tr('chooseFromAList'), TEXT: tr('writtenAnswer') };
export const STATUS: Record<string, [string, Tint]> = { DRAFT: [tr('draft'), 'default'], PUBLISHED: [tr('published'), 'success'], CLOSED: [tr('closed'), 'warning'] };
const rate = (text: string): Question => ({ type: 'RATING', text, options: [], required: true });
// i18n-data: أسئلة النموذج تُحفظ مع الاستبيان ويمكن تعديلها.
export const COURSE_TEMPLATE: Question[] = ['وضوح أهداف المقرر وخطته', 'وضوح شرح المدرّس وتنظيمه', 'التزام المدرّس بمواعيد المحاضرات', 'تشجيع المدرّس على السؤال والمشاركة', 'ملاءمة المراجع والمواد التعليمية', 'عدالة أساليب التقييم ووضوحها', 'رضاك العام عن المقرر'].map(rate).concat([{ type: 'TEXT', text: 'ملاحظات أو اقتراحات', options: [], required: false }]);
export const emptyQuestion = (): Question => ({ type: 'RATING', text: '', options: [], required: true });
