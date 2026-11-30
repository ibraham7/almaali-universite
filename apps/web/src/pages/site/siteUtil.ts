export const PATH_OF: Record<string, string> = { EVENT: '/events', RESEARCH: '/research', GRADUATE_STORY: '/graduates', GRADUATE_NEWS: '/graduates', CAMPUS: '/campus' };

export const isUpcoming = (item: { startsAt: string | null; endsAt: string | null }) => Boolean(item.startsAt && (new Date(item.startsAt) >= new Date() || (item.endsAt && new Date(item.endsAt) >= new Date())));
