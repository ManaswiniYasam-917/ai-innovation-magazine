// Extracts an honest, strictly document-grounded "At a Glance" executive snapshot
// from a project's actual uploaded text. Never fabricates data or statistics.

const KNOWN_TECH_TERMS = [
  'Python', 'JavaScript', 'TypeScript', 'React', 'Next.js', 'Vue', 'Angular',
  'Node.js', 'Express', 'Django', 'Flask', 'FastAPI', 'Spring Boot', 'Java', 'C++', 'C#',
  'TensorFlow', 'PyTorch', 'Keras', 'Scikit-learn', 'OpenCV', 'YOLOv8', 'YOLO', 'BERT',
  'Transformer', 'Transformers', 'CNN', 'RNN', 'LSTM', 'GAN', 'Autoencoder', 'LLM', 'NLP',
  'Arduino', 'Raspberry Pi', 'ESP32', 'ESP8266', 'IoT', 'MQTT', 'BLE', 'LoRa',
  'MongoDB', 'PostgreSQL', 'MySQL', 'SQLite', 'SQL', 'Firebase', 'Supabase', 'Redis',
  'Prisma', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Tailwind', 'HTML', 'CSS',
  'REST API', 'GraphQL', 'WebRTC', 'Pandas', 'NumPy', 'Matplotlib', 'MATLAB', 'Flutter',
  'React Native', 'Android', 'Kotlin', 'Swift', 'Blockchain', 'Solidity', 'GIS',
];

// Split text into sentences without breaking on dots inside Node.js, Next.js, Dr., e.g., i.e., vs.
function splitSentences(text) {
  const safe = String(text || '')
    .replace(/^###\s+/gm, '')
    .replace(/\s+/g, ' ')
    .replace(/\b(Node|React|Next|Vue|Express|Dr|Mr|Mrs|Prof|St|vs|e\.g|i\.e|etc)\./gi, '$1§DOT§')
    .trim();
  const raw = safe.match(/[^.!?]+[.!?]/g) || (safe ? [safe] : []);
  return raw.map((s) => s.replace(/§DOT§/g, '.').trim()).filter(Boolean);
}

function firstSentence(text, maxLen = 190) {
  const sentences = splitSentences(text);
  const s = sentences[0] || '';
  return s.length > maxLen ? s.slice(0, maxLen - 1).trim() + '…' : s;
}

export function extractPullQuote(text, maxLen = 180) {
  const sentences = splitSentences(text);
  if (!sentences.length) return '';
  // Prefer a crisp mid-length impactful sentence from the document itself
  const candidate =
    sentences.find((s) => s.length >= 52 && s.length <= maxLen) ||
    sentences[0];
  return candidate.length >= 40 && candidate.length <= maxLen + 25 ? candidate : '';
}

function extractTargetUsers(project) {
  const corpus = [project.applications, project.introduction, project.abstract]
    .filter(Boolean)
    .join(' ');
  const userHints = [
    { re: /\bfarmers?|agricult/i, label: 'Farmers & Agribusinesses' },
    { re: /\bstudents?|learners?|academic|campus/i, label: 'Students & Educators' },
    { re: /\bdoctors?|patients?|hospital|clinician|health/i, label: 'Healthcare Providers & Patients' },
    { re: /\bdrivers?|commuters?|pedestrians?|traffic|transport/i, label: 'Commuters & Transit Authorities' },
    { re: /\bsoldiers?|defense|military|combat/i, label: 'Defense & Field Personnel' },
    { re: /\bfactories|industrial|manufactur/i, label: 'Industrial Operations' },
    { re: /\bengineers?|developers?|researchers?/i, label: 'Engineers & Researchers' },
    { re: /\bcitizens?|municipal|authorities|urban/i, label: 'Civic & Urban Teams' },
  ];
  const hits = userHints.filter((h) => h.re.test(corpus)).map((h) => h.label);
  return hits.slice(0, 4);
}

function extractModules(project) {
  const modules = [];
  const rawSections = [project.architecture, project.algorithm, project.applications].filter(Boolean);
  for (const sec of rawSections) {
    const lines = sec.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      if (line.startsWith('### ')) {
        const clean = line.replace(/^###\s+/, '').replace(/:$/, '').trim();
        // Skip generic wrapper headings like "Core System Modules" when bullet items describe the real modules
        const isGenericWrapper = /\b(core|main|system|platform|app|application)\s+(modules|components|features|overview|layers)\b/i.test(clean);
        if (!isGenericWrapper && clean.length >= 4 && clean.length <= 48 && !modules.includes(clean)) {
          modules.push(clean);
        }
      } else if (/^[-•*]\s+/.test(line)) {
        const clean = line.replace(/^[-•*]\s+/, '').split(/[:–—-]/)[0].trim();
        if (clean.length >= 4 && clean.length <= 42 && !modules.includes(clean)) {
          modules.push(clean);
        }
      }
      if (modules.length >= 4) break;
    }
    if (modules.length >= 4) break;
  }

  // Fallback to real present section names if document didn't list sub-modules
  if (modules.length < 2) {
    const candidates = [
      ['Problem & Scope', project.introduction],
      ['System Architecture', project.architecture],
      ['Proposed Model', project.algorithm],
      ['Key Outcomes', project.results],
    ];
    candidates.forEach(([label, content]) => {
      if (content && !modules.includes(label) && modules.length < 4) {
        modules.push(label);
      }
    });
  }
  return modules.slice(0, 4);
}

export function extractExecutiveSnapshot(project) {
  const fullText = [
    project.title,
    project.abstract,
    project.introduction,
    project.architecture,
    project.algorithm,
    project.results,
    project.applications,
    project.conclusion,
  ]
    .filter(Boolean)
    .join(' ');

  // Detect problem sentence honestly from document text
  const introSentences = splitSentences(project.introduction || project.abstract || '');
  const problemSentence =
    introSentences.find((s) => /problem|challenge|issue|lack|difficult|manual|gap|inefficien|need/i.test(s)) ||
    firstSentence(project.introduction) ||
    firstSentence(project.abstract);

  const solutionSentence =
    firstSentence(project.algorithm) ||
    firstSentence(project.architecture) ||
    firstSentence(project.abstract);

  // Exact technology chips literally present in document text
  const techStack = KNOWN_TECH_TERMS.filter((term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^A-Za-z0-9])${escaped}(?:$|[^A-Za-z0-9])`, 'i');
    return re.test(fullText);
  }).slice(0, 10);

  return {
    problem: problemSentence ? problemSentence.trim().slice(0, 210) : '',
    solution: solutionSentence ? solutionSentence.trim().slice(0, 210) : '',
    modules: extractModules(project),
    techStack,
    targetUsers: extractTargetUsers(project),
  };
}
