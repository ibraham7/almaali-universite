// تصنيف الفصل يُحدَّد تلقائياً من رقمه: الأول والثاني إلزاميان (يُلزم الطالب بمقرراتهما الإجبارية)، وما بعدهما (الصيفي) اختياري.
export const isMandatorySemesterNumber = (semesterNumber: number): boolean => semesterNumber === 1 || semesterNumber === 2;
