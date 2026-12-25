import { createDefaultLeadership } from './leadership';

export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const DEPARTMENTS = [
  'AI & ML',
  'CSE-AIML',
  'CSE',
  'CSE-DS',
  'ECE',
  'EEE',
  'IT',
  'MECH',
  'CIVIL',
  'IoT',
  'General',
];

export const DEPARTMENT_COLORS = {
  'AI & ML': '#F26522',
  'CSE-AIML': '#F26522',
  CSE: '#1F2A44',
  'CSE-DS': '#0E7C7B',
  ECE: '#4338ca',
  EEE: '#b45309',
  IT: '#0369a1',
  MECH: '#475569',
  CIVIL: '#15803d',
  IoT: '#0E7C7B',
  General: '#64748b',
};

export function getDepartmentColor(dept) {
  return DEPARTMENT_COLORS[dept] || '#0E7C7B';
}

export function getComingJanuaryYear() {
  const now = new Date();
  // If we are in Jan, default to current year; otherwise coming January (next year)
  return now.getMonth() === 0 ? now.getFullYear() : now.getFullYear() + 1;
}

export const DEFAULT_MAGAZINE_ID = 'mag-ai-innovation-jan';

export const DEFAULT_STATIC_COVER = '/images/static-cover-image.jpg';
export const DEFAULT_FRONT_COVER = '/images/robot-cover-photo.jpg';
export const DEFAULT_BACK_COVER = '/images/campus-thankyou.jpg';

export function createDefaultMagazine() {
  const now = Date.now();
  return {
    id: DEFAULT_MAGAZINE_ID,
    name: 'AI Innovation',
    month: 'January',
    year: getComingJanuaryYear(),
    coverImage: DEFAULT_STATIC_COVER,
    frontCoverImage: DEFAULT_FRONT_COVER,
    frontCoverFocalX: 50,
    frontCoverFocalY: 50,
    showTitleOnCover: false,
    backCoverImage: DEFAULT_BACK_COVER,
    backCoverFocalX: 50,
    backCoverFocalY: 45,
    showBackCoverChip: false,
    showBackCoverQr: false,
    showBackCoverAbout: false,
    thankYouImage: DEFAULT_BACK_COVER,
    thankYouFocalX: 50,
    thankYouFocalY: 45,
    thankYouPanelAlign: 'left',
    thankYouTone: 'light',
    editorNote: '',
    editorSignatureName: '',
    editorSignatureDesignation: '',
    chapterStart: 'new-page', // 'new-page' | 'continue'
    accentColor: '#F26522',
    department: 'CSE-AIML',
    leadershipPage1Title: 'Guiding Our Innovators',
    leadershipPage2Title: 'Messages from the Management',
    leadership: createDefaultLeadership('CSE-AIML'),
    createdAt: now,
    updatedAt: now,
  };
}

export function createEmptyMagazine({ name = 'AI Innovation', month = 'February', year = getComingJanuaryYear() } = {}) {
  const now = Date.now();
  return {
    id: `mag-${now}-${Math.random().toString(36).slice(2, 6)}`,
    name: name.trim() || 'AI Innovation',
    month,
    year: Number(year) || getComingJanuaryYear(),
    coverImage: DEFAULT_STATIC_COVER,
    frontCoverImage: DEFAULT_FRONT_COVER,
    frontCoverFocalX: 50,
    frontCoverFocalY: 50,
    showTitleOnCover: false,
    backCoverImage: DEFAULT_BACK_COVER,
    backCoverFocalX: 50,
    backCoverFocalY: 45,
    showBackCoverChip: false,
    showBackCoverQr: false,
    showBackCoverAbout: false,
    thankYouImage: DEFAULT_BACK_COVER,
    thankYouFocalX: 50,
    thankYouFocalY: 45,
    thankYouPanelAlign: 'left',
    thankYouTone: 'light',
    editorNote: '',
    editorSignatureName: '',
    editorSignatureDesignation: '',
    chapterStart: 'new-page',
    accentColor: '#F26522',
    department: 'CSE-AIML',
    leadershipPage1Title: 'Guiding Our Innovators',
    leadershipPage2Title: 'Messages from the Management',
    leadership: createDefaultLeadership('CSE-AIML'),
    createdAt: now,
    updatedAt: now,
  };
}

export function convertProjectToChapter(project, magazineId, order) {
  const studentsArr = Array.isArray(project.students)
    ? project.students.filter(Boolean)
    : String(project.studentsText || '')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);

  return {
    ...project,
    id: project.id?.startsWith('ch-') ? project.id : `ch-${project.id || `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`}`,
    magazineId,
    order,
    title: project.title || `Chapter ${order}`,
    author: project.author || studentsArr.join(' · '),
    rollNo: project.rollNo || '',
    students: studentsArr,
    department: project.department || project.category || 'AI & ML',
    category: project.category || project.department || 'AI & ML',
    tags: Array.isArray(project.tags) && project.tags.length
      ? project.tags
      : [project.category, project.department].filter(Boolean),
    hidden: Boolean(project.hidden),
    updatedAt: Date.now(),
    createdAt: project.createdAt || Date.now(),
  };
}

export function getMonthIndex(monthName) {
  const idx = MONTHS.findIndex((m) => m.toLowerCase() === String(monthName || '').toLowerCase());
  return idx >= 0 ? idx : 0;
}

export function formatIssueLabel(mag) {
  return `${mag.month} Issue ${mag.year}`;
}

export function formatDateShort(ts) {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function estimateTagsFromText(text, department, category) {
  const corpus = String(text || '').toLowerCase();
  const candidates = [
    ['AI', /\bartificial intelligence\b|\bai\b/],
    ['Machine Learning', /\bmachine learning\b|\bml\b/],
    ['Deep Learning', /\bdeep learning\b|\bcnn\b|\brnn\b|\btransformer/],
    ['Computer Vision', /\bcomputer vision\b|\byolo\b|\bopencv\b|\bimage/],
    ['NLP', /\bnlp\b|\bllm\b|\blanguage model\b|\bbart\b|\bbert\b/],
    ['IoT', /\biot\b|\besp32\b|\barduino\b|\bsensor/],
    ['Web App', /\breact\b|\bnext\.js\b|\bnode\.js\b|\bweb\b/],
    ['Agriculture', /\bfarm|\bagri|\bcrop|\blease/],
    ['Healthcare', /\bmedical\b|\bhealth|\bpatient|\bclinical/],
    ['Data Science', /\bdata science\b|\banalytics\b|\bdataset\b|\bpredict/],
  ];
  const out = [];
  for (const [label, re] of candidates) {
    if (re.test(corpus) && !out.includes(label)) out.push(label);
    if (out.length >= 4) break;
  }
  if (!out.length) {
    if (category) out.push(category);
    if (department && department !== category) out.push(department);
  }
  return out;
}
