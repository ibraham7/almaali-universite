import { tNav } from '../../i18n';

// هيكل لوحة الموقع: أقسام رئيسية لكل منها أقسام فرعية. يظهر بالقائمة الجانبية (تحت «لوحة الموقع») ويُعرض بصفحة
// /site-admin?tab=<قسم>&sub=<فرعي>. أقسام «إدارة المحتوى» الثلاثة الأولى تُجمع تحت عنوان واحد.
export interface SiteAdminSub { id: string; label: string }
export interface SiteAdminSection { id: string; label: string; group?: 'content'; subs: SiteAdminSub[] }

export const SITE_ADMIN_GROUP_LABEL = tNav('contentManagement');

export const SITE_ADMIN_SECTIONS: SiteAdminSection[] = [
  {
    id: 'settings', label: tNav('generalTexts'), group: 'content',
    subs: [{ id: 'ui', label: tNav('publicInterfaceTexts') }, { id: 'footer', label: tNav('headerAndFooterTexts') }, { id: 'shared', label: tNav('textsSharedBetweenPages') }],
  },
  {
    id: 'items', label: tNav('contentItems'), group: 'content',
    subs: [
      { id: 'stat', label: tNav('universityInNumbers') }, { id: 'value', label: tNav('values') }, { id: 'goal', label: tNav('goals') }, { id: 'milestone', label: tNav('historyOfTheUniversityStages') },
      { id: 'step', label: tNav('applicationSteps') }, { id: 'faq', label: tNav('frequentlyAskedQuestions') }, { id: 'newsCategory', label: tNav('newsCategories') }, { id: 'org', label: tNav('organizationalStructure') }, { id: 'quick', label: tNav('quickLinksHome') },
    ],
  },
  { id: 'academic', label: tNav('collegesAndSpecializations'), group: 'content', subs: [{ id: 'colleges', label: tNav('colleges') }, { id: 'departments', label: tNav('academicDepartments') }, { id: 'programs', label: tNav('specializations') }] },
  { id: 'news', label: tNav('newsAndAnnouncements'), subs: [{ id: 'news', label: tNav('news') }, { id: 'announcements', label: tNav('announcements') }, { id: 'categories', label: tNav('manageNewsCategories') }] },
  { id: 'events', label: tNav('eventsAndUniversityActivities'), subs: [{ id: 'events', label: tNav('events') }, { id: 'activities', label: tNav('universityActivities') }, { id: 'conferences', label: tNav('conferencesAndSeminars') }] },
  { id: 'research', label: tNav('scientificResearch'), subs: [{ id: 'research', label: tNav('researchPapers') }, { id: 'conferences', label: tNav('scientificConferences') }, { id: 'initiatives', label: tNav('researchInitiatives') }] },
  { id: 'graduates', label: tNav('graduates'), subs: [{ id: 'content', label: tNav('graduatesSectionContent') }, { id: 'stories', label: tNav('graduateStoriesAndExperiences') }] },
  { id: 'campus', label: tNav('campusLife'), subs: [{ id: 'student', label: tNav('studentActivities') }, { id: 'services', label: tNav('universityServicesAndFacilities') }, { id: 'community', label: tNav('communityInitiativesAndActivities') }] },
  { id: 'testimonials', label: tNav('testimonials'), subs: [{ id: 'add', label: tNav('addATestimonialOrQuote') }, { id: 'edit', label: tNav('editTestimonials') }, { id: 'publish', label: tNav('publishAndHideTestimonials') }] },
  { id: 'media', label: tNav('media'), subs: [{ id: 'images', label: tNav('images') }, { id: 'files', label: tNav('websiteFiles') }, { id: 'used', label: tNav('manageMediaUsedOnPages') }] },
  { id: 'messages', label: tNav('contactMessages'), subs: [{ id: 'inbox', label: tNav('incomingMessages') }, { id: 'details', label: tNav('viewMessageDetails') }, { id: 'status', label: tNav('messageStatusNewReadHandled') }] },
];

// القسم والفرعي الحاليان من عنوان الصفحة (أول قسم وأول فرعي افتراضيًا).
export function resolveSiteAdminPath(tab: string | null, sub: string | null) {
  const section = SITE_ADMIN_SECTIONS.find((item) => item.id === tab) ?? SITE_ADMIN_SECTIONS[0];
  const subItem = section.subs.find((item) => item.id === sub) ?? section.subs[0];
  return { section, sub: subItem };
}
