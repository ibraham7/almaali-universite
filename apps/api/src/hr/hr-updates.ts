// نص «أحدث التحديثات» الذي يراه الموظف عن ملفه، من سجل التعديلات.
export const UPDATE_TEXT: Record<string, string> = {
  HR_EMPLOYEE_CREATED: 'تم إنشاء ملفك الوظيفي', HR_EMPLOYEE_UPDATED: 'تم تحديث بيانات ملفك',
  HR_QUALIFICATION_CREATED: 'تمت إضافة مؤهل', HR_QUALIFICATION_UPDATED: 'تم تعديل مؤهل', HR_QUALIFICATION_DELETED: 'تم حذف مؤهل',
  HR_RECORD_CREATED: 'تمت إضافة', HR_RECORD_UPDATED: 'تم تعديل', HR_RECORD_DELETED: 'تم حذف',
};
export function updateText(action: string, details: string | null): { text: string; tone: string } | null {
  let d: { summary?: string; changes?: Array<{ label: string }> } = {};
  try { d = JSON.parse(details ?? '{}') as typeof d; } catch { /* سجل قديم */ }
  const base = UPDATE_TEXT[action]; if (!base) return null;
  if (action === 'HR_EMPLOYEE_CREATED') return { text: base, tone: 'JOB' };
  if (action === 'HR_EMPLOYEE_UPDATED') {
    const labels = (d.changes ?? []).map((c) => c.label).filter((l) => l !== 'ملاحظات');
    if (!labels.length) return null;
    return { text: `${base}: ${labels.slice(0, 3).join('، ')}${labels.length > 3 ? ' وغيرها' : ''}`, tone: 'JOB' };
  }
  // «مؤهل <العنوان> — <الاسم>» أو «<النوع>: <العنوان> — <الاسم>»
  const summary = d.summary ?? ''; const cut = summary.lastIndexOf(' — '); const what = cut > 0 ? summary.slice(0, cut) : summary;
  if (action.startsWith('HR_QUALIFICATION')) return { text: what ? `${base}: ${what.replace(/^مؤهل /, '')}` : base, tone: 'DEGREE' };
  return { text: what ? `${base} ${what}` : `${base} سجل في ملفك`, tone: 'RECORD' };
}
