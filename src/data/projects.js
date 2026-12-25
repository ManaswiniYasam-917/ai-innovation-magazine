// Built-in Official College Template Preview (derived directly from the uploaded
// 10-slide Dr. RVR NRI Institute of Technology presentation template).
// No fake student projects or fabricated numbers are included here.
export const BUILT_IN_PROJECTS = [
  {
    id: 'official-template-guide',
    isTemplateGuide: true,
    category: 'Official Template',
    title: 'Dr. RVR NRI Official Project Template',
    summary:
      'Complete 10-page academic flipbook reference matching the official college presentation format — ready to preview or use when uploading your .docx or .pdf projects.',
    department: '[Department Name]',
    students: ['[Students name]  [Roll no.]'],
    guide: '',
    thumbnail: '/images/template-preview-thumb.jpg',
    thankYouBg: '/images/campus-thankyou.jpg',
    thankYouFocalX: 50,
    thankYouFocalY: 45,
    thankYouPanelAlign: 'left',
    thankYouTone: 'light',
    architectureImage: '',
    resultImages: [],
    abstract:
      'Write the abstract as one single paragraph of approximately 100–200 words.\n\nBriefly include the problem, proposed approach, main results, and key outcome.',
    introduction:
      'Introduce the topic and explain its background and importance.\n\nDescribe the problem being addressed and why it needs a solution.\n\nState the project objectives and motivation.',
    architecture:
      'Explain the overall architecture and the main components of the project.\n\nDescribe how the components interact and how information flows through the system.',
    algorithm:
      'Explain the proposed algorithm or model and its main working steps.\n\nDescribe the input, processing, and expected output.',
    results:
      'Present the key results and observations from the project.\n\nExplain the outcomes using relevant performance measures and comparisons, where applicable.',
    comparisonTable: {
      headers: ['Criterion', 'Existing Approach', 'Proposed Project'],
      rows: [
        ['Method / Model', '[From source paper]', '[From source paper]'],
        ['Measured Metric', '[Actual value only]', '[Actual value only]'],
        ['Key Observation', '[From source paper]', '[From source paper]'],
      ],
    },
    applications:
      'Mention practical areas where the project or proposed method can be used.\n\nBriefly explain how it can be useful in real-world situations.',
    conclusion:
      'Summarize the work completed and the main findings.\n\nState how the project addresses the problem and mention possible future improvements.',
    references: '',
    sourceFileName: 'Official 10-Slide College Template',
    createdAt: 0,
  },
];

export function createEmptyProjectDraft() {
  return {
    id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    isTemplateGuide: false,
    category: 'AI & ML',
    title: '',
    summary: '',
    department: '',
    studentsText: '',
    guide: '',
    coverLogo: '',
    thumbnail: '',
    thankYouBg: '/images/campus-thankyou.jpg',
    thankYouFocalX: 50,
    thankYouFocalY: 45,
    thankYouPanelAlign: 'left',
    thankYouTone: 'light',
    architectureImage: '',
    resultImages: [],
    abstract: '',
    introduction: '',
    architecture: '',
    algorithm: '',
    results: '',
    comparisonTable: null,
    applications: '',
    conclusion: '',
    references: '',
    sourceFileName: '',
    createdAt: Date.now(),
  };
}

export const PROJECT_CATEGORIES = [
  'All',
  'AI & ML',
  'Computer Vision',
  'IoT & Embedded',
  'Data Science',
  'Healthcare AI',
  'Web & Systems',
  'Official Template',
];
