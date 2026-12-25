const timeFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit', hour12: true });
const dayFmt = new Intl.DateTimeFormat('ar-SY-u-nu-latn', { weekday: 'long' });
const dateFmt = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit' });

// «اليوم – 10:30 ص»، «أمس – 04:15 م»، اسم اليوم خلال أسبوع، وإلا التاريخ.
export function activityTime(value: string) {
  const date = new Date(value);
  const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0);
  const days = Math.floor((startOfToday.getTime() - new Date(date).setHours(0, 0, 0, 0)) / 86400000);
  const time = timeFmt.format(date);
  if (days <= 0) return `اليوم – ${time}`;
  if (days === 1) return `أمس – ${time}`;
  if (days < 7) return `${dayFmt.format(date)} – ${time}`;
  return dateFmt.format(date).replaceAll('-', '/');
}
