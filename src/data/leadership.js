// Default Leadership profiles and helpers for Magazine Issues.
// Only Chairman (Dr. Ravi Venkata Rao) and Vice-Chancellor (Dr. K. R. S. Sambasiva Rao)
// are pre-populated from user-provided profiles & photos; Principal, Registrar, and HOD
// remain clean placeholders until supplied by the user.

export const DEFAULT_CHAIRMAN_PHOTO = '/images/leadership-chairman.jpg';
export const DEFAULT_VC_PHOTO = '/images/leadership-vc.jpg';
export const DEFAULT_PRINCIPAL_PHOTO = '/images/leadership-principal.png';
export const DEFAULT_REGISTRAR_PHOTO = '/images/leadership-registrar.jpg';
export const DEFAULT_CEO_PHOTO = '/images/leadership-ceo.jpg';

export function createDefaultLeadership(department = 'CSE-AIML') {
  return [
    {
      id: 'lead-chairman',
      role: 'chairman',
      page: 1,
      order: 1,
      designation: 'CHAIRMAN & CHANCELLOR',
      name: 'Dr. Ravi Venkata Rao',
      qualification: 'Dr. RVR NRI Institute of Technology (Deemed to be University)',
      quote: '',
      photo: DEFAULT_CHAIRMAN_PHOTO,
      focalX: 50,
      focalY: 22,
      visible: true,
      sections: [
        {
          heading: 'Visionary Leadership',
          body: 'Bridging classical academic rigor with hands-on professional readiness, Dr. Rao has guided the Agiripalli campus from specialized institutes into a vibrant university ecosystem.',
        },
        {
          heading: 'Institutional Journey',
          body: 'Steered the Sri Durga Malleswari Educational Society from NRI College of Pharmacy (2007) and NRI Institute of Technology (2008) in Pothavarappadu to UGC Deemed-to-be University status in March 2026 as Dr. RVR NRI Institute of Technology.',
        },
        {
          heading: 'Leadership Philosophy',
          body: 'Champions application-oriented, value-based education that empowers students to become confident, industry-ready innovators.',
        },
      ],
      text: '',
    },
    {
      id: 'lead-vc',
      role: 'vc',
      page: 1,
      order: 2,
      designation: 'FOUNDING VICE-CHANCELLOR',
      name: 'Dr. K. R. S. Sambasiva Rao',
      qualification: 'Dr. RVR NRI Institute of Technology (Deemed to be University)',
      quote: '',
      photo: DEFAULT_VC_PHOTO,
      focalX: 50,
      focalY: 20,
      visible: true,
      sections: [
        {
          heading: 'Research-Driven Mission',
          body: 'Dedicated to preparing graduates who do not merely follow emerging technologies, but actively shape tomorrow through interdisciplinary inquiry and problem-solving.',
        },
        {
          heading: 'Core Academic Pillars',
          bullets: [
            'NEP-Aligned Academics: Outcome-based curricula and cross-disciplinary exploration.',
            'Innovation & Enterprise: Pairing fundamentals with funded research, consultancy, and industry partnerships.',
            'Global & Holistic Growth: Building employability, communication mastery, and international collaborations.',
          ],
        },
      ],
      text: '',
    },
    {
      id: 'lead-principal',
      role: 'principal',
      page: 2,
      order: 1,
      designation: 'PRINCIPAL & PRO-VICE CHANCELLOR',
      name: 'Dr. C. Naga Bhaskar',
      qualification: 'Dr. RVR NRI Institute of Technology (Deemed to be University)',
      quote: '',
      photo: DEFAULT_PRINCIPAL_PHOTO,
      focalX: 50,
      focalY: 22,
      visible: true,
      sections: [
        {
          heading: 'Academic Leadership & Research',
          body: 'Serving as Principal since June 2011 and Pro-Vice Chancellor, Dr. Bhaskar brings decades of teaching, CFD doctoral research, and academic administration.',
        },
        {
          heading: 'Honors & Contributions',
          body: 'Recipient of the National Merit Scholarship and JNTUK Best Teacher Award; Fellow of IEI, Chartered Engineer, ISTE & CMSI life member, and author of three textbooks.',
        },
      ],
      text: '',
    },
    {
      id: 'lead-registrar',
      role: 'registrar',
      page: 2,
      order: 2,
      designation: 'REGISTRAR',
      name: 'Dr. B. Raghava Rao',
      qualification: 'Dr. RVR NRI Institute of Technology (Deemed to be University)',
      quote: '',
      photo: DEFAULT_REGISTRAR_PHOTO,
      focalX: 50,
      focalY: 22,
      visible: true,
      sections: [
        {
          heading: 'University Governance',
          body: 'Serves as Registrar and Ex-officio Secretary of the Executive and Academic Councils at the Pothavarappadu, Agiripalli campus.',
        },
        {
          heading: 'Institutional Coordination',
          body: 'Oversees academic regulations, statutory compliance, examination governance, and official university correspondence (registrar@rvrnriuniversity.edu.in).',
        },
      ],
      text: '',
    },
    {
      id: 'lead-ceo',
      role: 'ceo',
      page: 2,
      order: 3,
      designation: 'CHIEF EXECUTIVE OFFICER',
      name: 'M. Tej Sai',
      qualification: 'Executive Council Member · Dr. RVR NRI Institute of Technology',
      quote: '',
      photo: DEFAULT_CEO_PHOTO,
      focalX: 50,
      focalY: 20,
      visible: true,
      sections: [
        {
          heading: 'Campus Modernization',
          body: 'Drives strategic administration, industry-aligned academic transformation, and student-centric initiatives across the university era.',
        },
        {
          heading: 'Future-Ready Vision',
          bullets: [
            'AI-Era Readiness: Building emerging tech and industry competencies.',
            'Modern Infrastructure: Advancing smart classrooms and upgraded labs.',
            'Holistic Mentorship: Empowering faculty to nurture student innovation.',
          ],
        },
      ],
      text: '',
    },
  ];
}

export function isLeadershipMemberFilled(member) {
  if (!member) return false;
  const hasName = Boolean(String(member.name || '').trim());
  const hasPhoto = Boolean(String(member.photo || '').trim());
  const hasText =
    Boolean(String(member.text || '').trim()) ||
    (Array.isArray(member.sections) && member.sections.length > 0);
  return hasName && (hasPhoto || hasText);
}

export function wordCountOfMember(member) {
  if (!member) return 0;
  const parts = [member.text || ''];
  if (Array.isArray(member.sections)) {
    member.sections.forEach((s) => {
      if (s.heading) parts.push(s.heading);
      if (s.body) parts.push(s.body);
      if (Array.isArray(s.bullets)) parts.push(...s.bullets);
    });
  }
  return parts.join(' ').trim().split(/\s+/).filter(Boolean).length;
}
