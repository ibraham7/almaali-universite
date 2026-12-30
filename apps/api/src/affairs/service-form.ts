import { tr, trTerm } from '../i18n/index.js';
import { BadRequestException } from '@nestjs/common';
import type { Links, Slot } from './document-docx.js';
import { norm } from '../timetable/timetable-parse.js';

// نموذج الخدمة: خانات القالب التي يعبّئها الطالب عند تقديم الطلب.
export const FIELD_TYPES = ['text', 'long', 'number', 'date', 'choice'] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export interface FormField { id: string; label: string; type: FieldType; required: boolean; options: string[] }
export interface FormAnswer { id: string; label: string; value: string }
export interface FormData { templateId: string; answers: FormAnswer[] }

export function studentFields(slots: Slot[], links: Links): FormField[] {
  return slots.filter((s) => links[s.id]?.source === 'student').map((s) => { const l = links[s.id]; return { id: s.id, label: l.label || s.label, type: l.type ?? 'text', required: l.required !== false, options: l.options ?? [] }; });
}

export function readAnswers(fields: FormField[], given: Record<string, unknown>): FormAnswer[] {
  const out: FormAnswer[] = []; const left: string[] = [];
  for (const f of fields) {
    const raw = given[f.id]; const value = (typeof raw === 'string' || typeof raw === 'number' ? String(raw) : '').trim();
    if (!value) { if (f.required) left.push(`«${f.label}»`); continue; }
    if (value.length > 1000) throw new BadRequestException(tr('students:theTextInLabelIsLongerThan', { label: trTerm(f.label) }));
    if (f.type === 'number' && !/^\d+([.,]\d+)?$/.test(value)) throw new BadRequestException(tr('students:enterANumberInLabel', { label: trTerm(f.label) }));
    if (f.type === 'choice' && !f.options.includes(value)) throw new BadRequestException(tr('students:chooseAValueFromTheListIn', { label: trTerm(f.label) }));
    if (f.type === 'date') { const d = new Date(`${value}T00:00:00Z`); if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new BadRequestException(tr('students:theDateInLabelIsNotValid', { label: trTerm(f.label) })); }
    // التاريخ يُحفظ كما يُكتب في الوثيقة: يوم/شهر/سنة.
    out.push({ id: f.id, label: f.label, value: f.type === 'date' ? value.split('-').reverse().join('/') : value });
  }
  if (left.length) throw new BadRequestException(tr('students:completeTheFormDetailsV0', { v0: left.join(tr('common:listSeparator')) }));
  return out;
}

// إجابات الطالب موزعة على خانات القالب الحالي. إن تغيّر القالب بعد تقديم الطلب تُطابق بالاسم، وما لا يُطابق يكمله الموظف.
export function answersFor(slots: Slot[], links: Links, templateId: string, data: FormData | null | undefined): Record<string, string> {
  if (!data?.answers?.length) return {}; const out: Record<string, string> = {};
  for (const f of studentFields(slots, links)) {
    const hit = data.templateId === templateId ? data.answers.find((a) => a.id === f.id) : data.answers.filter((a) => norm(a.label) === norm(f.label)); const one = Array.isArray(hit) ? (hit.length === 1 ? hit[0] : undefined) : hit;
    if (one) out[f.id] = one.value;
  }
  return out;
}
