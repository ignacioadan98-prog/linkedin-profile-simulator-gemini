import { extractText, getDocumentProxy } from 'unpdf';
import type {
  CalibratedScreening,
  CareerTone,
  ExperienceItem,
  LinkedInProfileSimulation,
  OutputLang
} from './schema.js';

export async function extractPdfTextWithPdfJs(buffer: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const { text } = await extractText(pdf, { mergePages: true });
  const raw = Array.isArray(text) ? text.join('\n') : String(text || '');
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFD]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function norm(str: string): string {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function slugify(name: string): string {
  return (
    norm(name)
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 40) || 'tu-perfil'
  );
}

function titleCaseIfAllCaps(s: string): string {
  const t = s.trim();
  if (t.length > 3 && t === t.toUpperCase() && /[A-ZÁÉÍÓÚÑ]/.test(t)) {
    const low = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'en']);
    return t
      .toLowerCase()
      .split(/\s+/)
      .map((w, i) => (i > 0 && low.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
      .join(' ');
  }
  return t;
}

const TRACK_CONFIG: Record<
  string,
  {
    stdRoleEs: string;
    stdRoleEn: string;
    vpEs: [string, string, string];
    vpEn: [string, string, string];
    kw: string[];
    demand: string[];
    boolQuery: string;
    boolTerms: string[];
    openRolesEs: string[];
    openRolesEn: string[];
  }
> = {
  tech: {
    stdRoleEs: 'Ingeniero/a de Software Full-Stack',
    stdRoleEn: 'Senior Full-Stack Engineer',
    vpEs: [
      'Desarrollo de aplicaciones web escalables, nube e integración de IA',
      'Especialista en arquitectura moderna, rendimiento y código mantenible',
      'Liderazgo técnico enfocado en entrega continua y resultados medibles'
    ],
    vpEn: [
      'Building scalable cloud web applications and AI-powered products',
      'End-to-end modern architecture, web performance, and clean systems',
      'Technical leadership driving measurable engineering outcomes'
    ],
    kw: ['TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'Java', 'SQL', 'PostgreSQL', 'AWS', 'GCP', 'Azure', 'Docker', 'Kubernetes', 'CI/CD', 'GraphQL', 'REST APIs', 'Testing', 'Git', 'IA Generativa'],
    demand: ['TypeScript', 'Arquitectura en la nube (AWS/GCP)', 'CI/CD', 'Integración de IA / LLMs', 'Diseño de sistemas', 'Pruebas automatizadas'],
    boolQuery: '("Software Engineer" OR "Full-Stack") AND ("TypeScript" OR "React") AND ("Node.js" OR "Python") AND ("AWS" OR "Cloud") AND ("CI/CD" OR "AI")',
    boolTerms: ['Full-Stack', 'TypeScript', 'React', 'Node.js', 'AWS', 'CI/CD', 'Testing'],
    openRolesEs: ['Ingeniero/a de Software Senior', 'Desarrollador/a Full-Stack', 'Líder Técnico'],
    openRolesEn: ['Senior Software Engineer', 'Full-Stack Engineer', 'Tech Lead']
  },
  data: {
    stdRoleEs: 'Especialista en Datos y Analítica',
    stdRoleEn: 'Senior Data & Analytics Specialist',
    vpEs: [
      'Transformando datos complejos en decisiones claras de negocio',
      'Modelado analítico, tableros ejecutivos y automatización de reportes',
      'Impulsando eficiencia y crecimiento con analítica avanzada'
    ],
    vpEn: [
      'Turning complex datasets into clear executive business decisions',
      'Data modeling, BI dashboards, and automated analytics pipelines',
      'Driving measurable growth through applied analytics'
    ],
    kw: ['SQL', 'Python', 'Power BI', 'Tableau', 'Looker', 'BigQuery', 'Snowflake', 'dbt', 'ETL', 'Machine Learning', 'Excel', 'Estadística', 'KPIs'],
    demand: ['SQL Avanzado', 'Python para Datos', 'Power BI / Looker', 'dbt & Modelado', 'Data Warehouse Cloud', 'Storytelling con Datos'],
    boolQuery: '("Data Analyst" OR "Analytics Engineer") AND ("SQL" AND "Python") AND ("Power BI" OR "Tableau" OR "Looker")',
    boolTerms: ['SQL', 'Python', 'Power BI', 'Tableau', 'ETL', 'KPIs'],
    openRolesEs: ['Analista de Datos Senior', 'Ingeniero/a de Analítica', 'Líder de BI'],
    openRolesEn: ['Senior Data Analyst', 'Analytics Engineer', 'BI Lead']
  },
  product: {
    stdRoleEs: 'Gerente de Producto Digital (Product Manager)',
    stdRoleEn: 'Senior Product Manager',
    vpEs: [
      'Alineando necesidades de usuarios, datos y objetivos de negocio',
      'Investigación continua, hojas de ruta y métricas de retención',
      'Liderazgo de equipos de producto orientado a crecimiento sostenible'
    ],
    vpEn: [
      'Aligning user insights, data, and business strategy into measurable growth',
      'Continuous discovery, roadmaps, and retention optimization',
      'Leading cross-functional product teams toward recurring revenue'
    ],
    kw: ['Product Management', 'Gestión de Producto', 'Roadmap', 'Hoja de Ruta', 'OKRs', 'Scrum', 'Agile', 'Jira', 'Figma', 'Amplitude', 'SQL', 'A/B Testing', 'SaaS', 'B2B', 'PLG'],
    demand: ['Product Analytics', 'Product-Led Growth', 'Estrategia de Producto con IA', 'Experimentación A/B', 'SQL para Producto'],
    boolQuery: '("Product Manager" OR "Product Owner") AND ("SaaS" OR "B2B") AND ("OKRs" OR "Roadmap") AND ("SQL" OR "A/B Testing")',
    boolTerms: ['Product Manager', 'Roadmap', 'OKRs', 'SQL', 'SaaS', 'A/B Testing'],
    openRolesEs: ['Gerente de Producto Senior', 'Product Owner', 'Líder de Producto'],
    openRolesEn: ['Senior Product Manager', 'Product Owner', 'Lead PM']
  },
  marketing: {
    stdRoleEs: 'Líder de Marketing Digital y Crecimiento',
    stdRoleEn: 'Growth & Digital Marketing Lead',
    vpEs: [
      'Aumentando adquisición y ventas con retorno de inversión medible',
      'Campañas de pago, posicionamiento SEO y automatización CRM',
      'Estrategia integral enfocada en reducir costos y retener clientes'
    ],
    vpEn: [
      'Scaling customer acquisition and retention with measurable ROI',
      'Paid media, technical SEO, CRO, and CRM automation',
      'Full-funnel growth strategy lowering CAC and lifting LTV'
    ],
    kw: ['Growth Marketing', 'Marketing Digital', 'Google Ads', 'Meta Ads', 'LinkedIn Ads', 'GA4', 'SEO', 'CRO', 'HubSpot', 'CRM', 'Email Marketing', 'Shopify', 'Looker'],
    demand: ['Google Analytics 4', 'Optimización de Conversión (CRO)', 'Automatización CRM', 'Campañas de Pago', 'Flujos con IA'],
    boolQuery: '("Growth Marketing" OR "Marketing Digital") AND ("Google Ads" OR "Meta Ads") AND ("GA4" OR "SEO") AND ("HubSpot" OR "CRO")',
    boolTerms: ['Growth Marketing', 'Google Ads', 'Meta Ads', 'GA4', 'SEO', 'HubSpot', 'CRO'],
    openRolesEs: ['Líder de Growth Marketing', 'Especialista en Marketing Digital', 'Performance Manager'],
    openRolesEn: ['Growth Marketing Manager', 'Performance Marketing Lead', 'Demand Gen Manager']
  },
  general: {
    stdRoleEs: 'Profesional Especializado',
    stdRoleEn: 'Experienced Specialist',
    vpEs: [
      'Impulsando eficiencia operativa, calidad y metas medibles',
      'Resolución de retos complejos con orden y mejora continua',
      'Liderazgo colaborativo enfocado en resultados comprobables'
    ],
    vpEn: [
      'Driving operational efficiency, quality, and measurable team goals',
      'Solving complex challenges with clarity and continuous improvement',
      'Cross-functional leadership focused on verifiable outcomes'
    ],
    kw: ['Gestión de Proyectos', 'Liderazgo', 'Análisis de Datos', 'Excel', 'Comunicación', 'Mejora Continua', 'Atención al Cliente', 'Planificación Estratégica'],
    demand: ['Gestión de Proyectos', 'Análisis de KPIs', 'Productividad con IA', 'Mejora Continua', 'Comunicación Ejecutiva'],
    boolQuery: '("Gestión de Proyectos" OR "Especialista") AND ("KPIs" OR "Análisis") AND ("Liderazgo" OR "Mejora Continua")',
    boolTerms: ['Gestión de Proyectos', 'Liderazgo', 'Análisis', 'Excel', 'Mejora Continua'],
    openRolesEs: ['Especialista Senior', 'Coordinador/a de Proyectos', 'Consultor/a'],
    openRolesEn: ['Senior Specialist', 'Project Coordinator', 'Consultant']
  }
};

const DATE_RE =
  /(\b(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)\w*\.?\s*\d{4}|\b\d{1,2}\/\d{4}|\b(?:19|20)\d{2})\s*(?:[-–—]|a\b|al\b|to\b)\s*(actual\w*|present\w*|hoy|current|vigente|(?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)\w*\.?\s*\d{4}|\d{1,2}\/\d{4}|(?:19|20)\d{2})/i;

const SECTION_RE: Record<string, RegExp> = {
  summary: /^(perfil|resumen|acerca de|sobre m[ií]|extracto|objetivo|summary|about|profile)\b/i,
  experience: /^(experiencia|trayectoria|historial laboral|work experience|experience|employment)\b/i,
  education: /^(educaci[oó]n|formaci[oó]n|estudios|education|academic)\b/i,
  skills: /^(habilidades|aptitudes|competencias|tecnolog[ií]as|herramientas|skills|technologies)\b/i,
  certifications: /^(certificaciones|cursos|licencias|diplomados|certifications|licenses)\b/i,
  languages: /^(idiomas|lenguas|languages)\b/i
};

const WEAK_STARTS: Array<[RegExp, string]> = [
  [/^responsable de\s+/i, 'Lideré y ejecuté '],
  [/^encargad[oa] de\s+/i, 'Gestioné de extremo a extremo '],
  [/^apoyo en\s+/i, 'Impulsé y colaboré en '],
  [/^ayud[eé] a\s+/i, 'Contribuí directamente a '],
  [/^responsible for\s+/i, 'Led and delivered '],
  [/^helped\s+(with\s+|to\s+)?/i, 'Contributed directly to ']
];

function hasMetric(t: string): boolean {
  return /(\d+\s*%|[$€£]\s*\d+|\d+\s*(k|m|mm|mil|millones|usd|eur|x)\b|\+\s*\d+|\b\d{2,}\s*(usuarios|clientes|personas|proyectos|empresas|horas|d[ií]as|ventas|leads|users|clients|projects))/i.test(
    t
  );
}

export function analyzeCvLocally(params: {
  cvText: string;
  targetRole?: string;
  jobDescription?: string;
  tone: CareerTone;
  lang: OutputLang;
}): { profile: LinkedInProfileSimulation; calibratedScreening: CalibratedScreening } {
  const raw = params.cvText.replace(/\r/g, '').trim();
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const sec: Record<string, string[]> = {
    header: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: []
  };

  let active = 'header';
  for (const line of lines) {
    const clean = line.replace(/^[\s•●\-–—*#]+|[\s:•●\-–—*#]+$/g, '').trim();
    let hit: string | null = null;
    if (clean.length > 2 && clean.length <= 42) {
      for (const [k, re] of Object.entries(SECTION_RE)) {
        if (re.test(clean)) {
          hit = k;
          break;
        }
      }
    }
    if (hit) {
      active = hit;
      continue;
    }
    sec[active].push(line);
  }

  let name = 'Profesional LinkedIn';
  let originalHeadline = '';
  for (const l of sec.header.slice(0, 7)) {
    if (/^(curriculum|cv|hoja de vida|resume)$/i.test(l)) continue;
    if (/@|http|www\.|\+?\d[\d\s\-()]{6,}/.test(l)) continue;
    const wc = l.split(/\s+/).length;
    if (name === 'Profesional LinkedIn' && wc >= 2 && wc <= 5 && l.length <= 48 && !/[|•·]/.test(l)) {
      name = titleCaseIfAllCaps(l);
    } else if (name !== 'Profesional LinkedIn' && !originalHeadline && l.length <= 120) {
      originalHeadline = l;
    }
  }

  const email = (raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [''])[0];
  const linkedinMatch = raw.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = raw.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const portfolioMatch = raw.match(/https?:\/\/(?!(?:www\.)?(?:linkedin|facebook|instagram|twitter|x)\.com)[^\s|,;)]+/i);
  const portfolioUrl = portfolioMatch?.[0] || (githubMatch ? `https://${githubMatch[0].replace(/^https?:\/\//, '')}` : '');
  const hasMessyOriginalUrl = Boolean(linkedinMatch && /[a-f0-9]{6,}$/i.test(linkedinMatch[0]));
  const customSlug = `linkedin.com/in/${slugify(name)}`;

  const locLine =
    sec.header.find((l) =>
      /madrid|barcelona|valencia|méxico|cdmx|monterrey|bogotá|medellín|buenos aires|santiago|lima|quito|montevideo|san josé|remoto|remote|miami|london|españa|colombia|chile|perú|argentina/i.test(
        l
      )
    ) || '';
  const location = locLine ? locLine.split(/[|•·]/)[0].trim() : 'Ubicación por confirmar (Remoto / Híbrido)';

  // Detect track
  const nAll = norm(raw + ' ' + (params.targetRole || ''));
  let track = 'general';
  let bestHits = 0;
  for (const [k, cfg] of Object.entries(TRACK_CONFIG)) {
    if (k === 'general') continue;
    const hits = cfg.kw.filter((w) => nAll.includes(norm(w))).length;
    if (hits > bestHits) {
      bestHits = hits;
      track = k;
    }
  }
  if (bestHits < 2) track = 'general';
  const cfg = TRACK_CONFIG[track];

  // Extract skills
  const skillMap = new Map<string, string>();
  for (const l of sec.skills) {
    const stripped = l.replace(/^[^:]{2,26}:\s*/, '');
    for (const part of stripped.split(/[,|•·;/]+/)) {
      const c = part.trim();
      if (c.length >= 2 && c.length <= 34 && c.split(/\s+/).length <= 4) {
        skillMap.set(norm(c), c);
      }
    }
  }
  for (const kw of cfg.kw) {
    if (nAll.includes(norm(kw)) && !skillMap.has(norm(kw))) skillMap.set(norm(kw), kw);
  }
  const allSkills = Array.from(skillMap.values()).slice(0, 18);
  const top5Skills = (allSkills.length ? allSkills : cfg.kw).slice(0, 5);

  // Extract experience
  const experience: ExperienceItem[] = [];
  let curExp: ExperienceItem | null = null;
  for (const line of sec.experience) {
    const dm = line.match(DATE_RE);
    const isBul = /^[\s]*([•●▪◦\-–—*]|\d+\.)\s+/.test(line);
    if (dm && !isBul) {
      const before = line.slice(0, dm.index).replace(/[|•·,\-–—(\[\s]+$/, '').trim();
      const after = line.slice((dm.index || 0) + dm[0].length).replace(/^[|•·,\-–—)\]\s]+/, '').trim();
      const parts = before.split(/\s*(?:\||—|–| - | en | at )\s*/i).filter(Boolean);
      const rawRole = parts[0] || 'Puesto profesional';
      curExp = {
        role: rawRole,
        standardizedRole: rawRole,
        company: parts[1] || '',
        dates: dm[0].trim(),
        location: after.length < 40 ? after : '',
        linkedSkills: [],
        bullets: []
      };
      experience.push(curExp);
    } else if (!curExp) {
      const parts = line.split(/\s*(?:\||—|–| - )\s*/).filter(Boolean);
      curExp = {
        role: parts[0] || line,
        standardizedRole: parts[0] || line,
        company: parts[1] || '',
        dates: '',
        location: '',
        linkedSkills: [],
        bullets: []
      };
      experience.push(curExp);
    } else if (!isBul && !curExp.company && curExp.bullets.length === 0 && line.length < 75) {
      curExp.company = line;
    } else {
      const orig = line.replace(/^[\s•●▪◦\-–—*]+\s*/, '').trim();
      if (orig.length < 8) continue;
      let opt = orig;
      let improved = false;
      for (const [re, rep] of WEAK_STARTS) {
        if (re.test(opt)) {
          opt = opt.replace(re, rep);
          improved = true;
          break;
        }
      }
      opt = opt.charAt(0).toUpperCase() + opt.slice(1);
      if (!/[.!?]$/.test(opt)) opt += '.';
      const metric = hasMetric(opt);
      curExp.bullets.push({
        original: orig,
        optimized: opt,
        hasMetric: metric,
        improved,
        metricSuggestion: metric ? '' : 'Añade una cifra real (% de mejora, ahorro de tiempo, usuarios o ingresos).'
      });
    }
  }

  for (const exp of experience) {
    const expText = norm(`${exp.role} ${exp.company} ${exp.bullets.map((b) => b.optimized).join(' ')}`);
    exp.linkedSkills = allSkills.filter((s) => expText.includes(norm(s))).slice(0, 5);
  }

  const isEn = params.lang === 'en';
  const primaryRole =
    params.targetRole?.trim() ||
    experience[0]?.role ||
    originalHeadline ||
    (isEn ? cfg.stdRoleEn : cfg.stdRoleEs);

  const vp = isEn ? cfg.vpEn : cfg.vpEs;
  const top3Str = top5Skills.slice(0, 3).join(', ');
  const top4Str = top5Skills.slice(0, 4).join(' · ');

  const headlineVariants = {
    seoImpact: `${primaryRole} | ${top3Str} | ${vp[0]}`.slice(0, 220),
    specialist: `${primaryRole} · ${top4Str} | ${vp[1]}`.slice(0, 220),
    executive: `${primaryRole} | ${vp[2]} | ${top5Skills.slice(0, 2).join(' & ')}`.slice(0, 220)
  };

  const originalSummary = sec.summary.join('\n').trim();
  const metricHighlights = experience
    .flatMap((e) => e.bullets)
    .filter((b) => b.hasMetric)
    .slice(0, 3)
    .map((b) => `• ${b.optimized}`);

  const optimizedAbout = isEn
    ? [
        `I help teams deliver verifiable outcomes as a ${primaryRole}. ${vp[0]}.`,
        originalSummary ? originalSummary.slice(0, 260) : '',
        metricHighlights.length ? `Key highlights:\n${metricHighlights.join('\n')}` : '',
        `Core skills: ${top5Skills.join(' · ')}.${email ? `\nContact: ${email}` : ''}`
      ]
        .filter(Boolean)
        .join('\n\n')
    : [
        `Ayudo a equipos y empresas a lograr resultados comprobables como ${primaryRole}. ${vp[0]}.`,
        originalSummary ? originalSummary.slice(0, 260) : '',
        metricHighlights.length ? `Logros recientes:\n${metricHighlights.join('\n')}` : '',
        `Habilidades clave: ${top5Skills.join(' · ')}.${email ? `\nContacto directo: ${email}` : ''}`
      ]
        .filter(Boolean)
        .join('\n\n');

  const education = sec.education.slice(0, 4).map((l) => {
    const parts = l.split(/\s*[|—–]\s*|\s+-\s+/).filter(Boolean);
    const yr = (l.match(/\b(?:19|20)\d{2}(?:\s*[-–—]\s*(?:(?:19|20)\d{2}|actual\w*|present\w*))?/i) || [''])[0];
    return { degree: parts[0] || l, institution: parts[1] || '', dates: yr };
  });

  const certifications = sec.certifications.slice(0, 5);
  const languages = sec.languages.length
    ? sec.languages.slice(0, 5).map((l) => {
        const parts = l.split(/[:(\-–—]/).map((s) => s.replace(/\)/g, '').trim());
        return { name: parts[0] || l, level: parts[1] || 'Competencia profesional' };
      })
    : [{ name: 'Español', level: 'Nativo o bilingüe' }];

  const missingKeywords2026 = cfg.demand.filter(
    (d) => !allSkills.some((s) => norm(s).includes(norm(d.split(/[/( ]/)[0])))
  );

  const profileSearchText = norm(
    `${headlineVariants.seoImpact} ${optimizedAbout} ${allSkills.join(' ')} ${experience.map((e) => e.role + ' ' + e.bullets.map((b) => b.optimized).join(' ')).join(' ')}`
  );
  const booleanTokens = cfg.boolTerms.map((term) => {
    const matched = profileSearchText.includes(norm(term.split(' ')[0]));
    return { term, matched, foundIn: matched ? 'Titular / Experiencia' : 'Falta agregar' };
  });

  const clicheChecks = [
    { re: /apasionad[oa]|passionate/i, phrase: 'Profesional apasionado/a', reason: 'Frase genérica muy repetida en plantillas.', replacement: 'Describe directamente lo que construyes y tu impacto.' },
    { re: /proactiv[oa]|din[aá]mic[oa]/i, phrase: 'Proactivo/a o Dinámico/a', reason: 'Adjetivo subjetivo sin respaldo medible.', replacement: 'Usa verbos concretos: Lideré, Diseñé, Optimicé.' },
    { re: /orientad[oa] a resultados|results-driven/i, phrase: 'Orientado/a a resultados', reason: 'Cliché frecuente que los reclutadores ignoran.', replacement: 'Muestra una métrica real lograda en tu puesto.' }
  ];
  const aiClicheAlerts = clicheChecks
    .filter((c) => c.re.test(raw))
    .map(({ phrase, reason, replacement }) => ({ phrase, reason, replacement }));

  const mCount = experience.flatMap((e) => e.bullets).filter((b) => b.hasMetric).length;
  const sHl = Math.min(20, (headlineVariants.seoImpact.length >= 55 ? 12 : 7) + 8);
  const sImp = Math.min(22, mCount >= 4 ? 22 : mCount * 5 + 4);
  const sAb = Math.min(18, optimizedAbout.length >= 180 ? 17 : 11);
  const sSk = Math.min(18, Math.round((Math.min(allSkills.length, 10) / 10) * 18));
  const sCo = Math.min(12, (experience.length ? 5 : 1) + (education.length ? 3 : 0) + (portfolioUrl ? 2 : 0) + 2);
  const sCl = Math.max(4, 10 - aiClicheAlerts.length * 2);
  const totalScore = sHl + sImp + sAb + sSk + sCo + sCl;

  const profile: LinkedInProfileSimulation = {
    name,
    location,
    customSlug,
    hasMessyOriginalUrl,
    email,
    portfolioUrl,
    primaryRole,
    detectedTrack: track,
    yearsExperience: Math.max(1, experience.length * 2),
    originalHeadline: originalHeadline || primaryRole,
    headlineVariants,
    openToRoles: Array.from(new Set([primaryRole, ...(isEn ? cfg.openRolesEn : cfg.openRolesEs)])).slice(0, 4),
    originalSummary,
    optimizedAbout,
    featuredSuggestions: [
      {
        type: portfolioUrl ? 'Portafolio / Enlace' : 'Documento PDF',
        title: portfolioUrl ? 'Portafolio y proyectos verificables' : `CV visual actualizado — ${name}`,
        description: portfolioUrl || 'Sube una versión de 1 página de tu CV en Destacado para descarga rápida.'
      },
      {
        type: 'Caso de éxito',
        title: `Logro destacado como ${primaryRole}`,
        description: metricHighlights[0]?.replace(/^•\s*/, '') || 'Documenta un proyecto con problema, solución y resultado medible.'
      },
      {
        type: 'Publicación fijada',
        title: `Aprendizajes clave en ${top5Skills[0] || primaryRole}`,
        description: 'Fijar una publicación propia aumenta la confianza en el escaneo inicial.'
      }
    ],
    experience,
    top5Skills,
    allSkills,
    missingKeywords2026,
    education,
    certifications,
    languages,
    recruiterIntelligence: {
      booleanSearchQuery: cfg.boolQuery,
      booleanTokens,
      titleStandardizationNote: `Título principal "${primaryRole}" optimizado para búsquedas de reclutadores.`,
      aiClicheAlerts,
      marketTrendsApplied: [
        'Titular estructurado para lectura móvil (primeros 70 caracteres)',
        'Habilidades vinculadas a cada puesto',
        'Tono directo sin frases genéricas'
      ],
      recruiterOutreachNote: `Hola [Nombre], vi que buscas talento para [Empresa]. Soy ${primaryRole} (${top3Str}) con experiencia comprobable. Me encantaría conectar.`.slice(0, 295),
      jobMatchSummary: params.jobDescription?.trim()
        ? 'Perfil analizado en modo local respecto a la vacante ingresada. Actualiza tu GEMINI_API_KEY para análisis semántico profundo con Gemini 4 Hydrogen.'
        : 'Perfil optimizado en modo local con extracción PDF.js limpia (sin letras alteradas). Actualiza tu GEMINI_API_KEY para reescritura avanzada con Gemini 4 Hydrogen.'
    },
    audit: {
      totalScore,
      tier: totalScore >= 82 ? 'Sobresaliente' : totalScore >= 62 ? 'Competitivo' : 'Por mejorar',
      summary:
        totalScore >= 82
          ? 'Perfil sólido y claro para reclutadores.'
          : 'Buena base; suma cifras concretas en tu experiencia y completa tus habilidades clave.',
      breakdown: [
        { label: 'Titular y visibilidad', score: sHl, max: 20 },
        { label: 'Logros con cifras', score: sImp, max: 22 },
        { label: 'Acerca de (Gancho + CTA)', score: sAb, max: 18 },
        { label: 'Habilidades buscadas', score: sSk, max: 18 },
        { label: 'Completitud del perfil', score: sCo, max: 12 },
        { label: 'Tono claro sin clichés', score: sCl, max: 10 }
      ],
      actions: [
        mCount < 3
          ? {
              status: 'warn',
              title: `Agrega métricas en tu experiencia (${mCount} detectadas)`,
              detail: 'Los logros con porcentajes, tiempos o montos aumentan los mensajes de reclutadores.',
              actionId: 'exp'
            }
          : { status: 'ok', title: `${mCount} logros con cifras detectados`, detail: 'Excelente evidencia concreta.' },
        {
          status: 'warn',
          title: 'Sube una foto profesional en la cabecera',
          detail: 'Un retrato claro con buena iluminación aumenta las visitas al perfil.',
          actionId: 'avatar'
        },
        ...(portfolioUrl
          ? [{ status: 'ok' as const, title: 'Enlace de portafolio detectado', detail: portfolioUrl }]
          : [
              {
                status: 'warn' as const,
                title: 'Agrega un enlace de portafolio o proyecto',
                detail: 'Demostrar tu trabajo en Destacado te diferencia de otros postulantes.',
                actionId: 'header' as const
              }
            ])
      ]
    }
  };

  const boolPct = Math.round((booleanTokens.filter((b) => b.matched).length / Math.max(1, booleanTokens.length)) * 100);
  const calibratedScreening: CalibratedScreening = {
    model: 'local-pdfjs-fallback',
    overallReadiness: totalScore,
    signals: [
      { id: 'scan_6s', label: 'Lectura rápida (6 segundos)', kind: 'probability', value: Math.min(96, sHl * 4 + 14), confidence: 86, verdict: 'Titular claro y escaneable' },
      { id: 'bool_match', label: 'Coincidencia en búsquedas', kind: 'probability', value: boolPct, confidence: 88, verdict: `${boolPct}% de palabras clave cubiertas` },
      { id: 'impact', label: 'Logros respaldados con cifras', kind: 'rubric', value: Math.round((sImp / 22) * 100), confidence: 84, verdict: `${mCount} métricas detectadas` }
    ]
  };

  return { profile, calibratedScreening };
}

export function createProfileFromScratchLocally(params: {
  name: string;
  currentRole: string;
  seniority: string;
  location: string;
  yearsExperience: number;
  skills: string;
  background: string;
  education?: string;
  languages?: string;
  portfolioUrl?: string;
  targetRole?: string;
  jobDescription?: string;
  tone: CareerTone;
  lang: OutputLang;
}): { profile: LinkedInProfileSimulation; calibratedScreening: CalibratedScreening } {
  const synthCv = [
    params.name,
    params.currentRole,
    [params.location, params.portfolioUrl].filter(Boolean).join(' | '),
    '',
    'EXPERIENCIA LABORAL',
    params.background,
    '',
    params.skills ? `HABILIDADES\n${params.skills}` : '',
    params.education ? `EDUCACIÓN\n${params.education}` : '',
    params.languages ? `IDIOMAS\n${params.languages}` : ''
  ]
    .filter((block) => block !== undefined)
    .join('\n');

  const res = analyzeCvLocally({
    cvText: synthCv,
    targetRole: params.targetRole || params.currentRole,
    jobDescription: params.jobDescription,
    tone: params.tone,
    lang: params.lang
  });

  res.profile.name = titleCaseIfAllCaps(params.name);
  res.profile.customSlug = `linkedin.com/in/${slugify(params.name)}`;
  if (params.location) res.profile.location = params.location;
  if (params.portfolioUrl) res.profile.portfolioUrl = params.portfolioUrl;
  res.profile.yearsExperience = Math.max(1, params.yearsExperience || res.profile.yearsExperience);

  const explicitSkills = params.skills
    .split(/[,;•·|\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
  if (explicitSkills.length) {
    res.profile.allSkills = Array.from(new Set([...explicitSkills, ...res.profile.allSkills])).slice(0, 24);
    res.profile.top5Skills = res.profile.allSkills.slice(0, 5);
  }

  return res;
}

export function evaluateRecruiterDecisionsLocally(params: {
  profile: LinkedInProfileSimulation;
  targetRole?: string;
  jobDescription?: string;
}): CalibratedScreening {
  const p = params.profile;
  const headline = p.headlineVariants?.seoImpact || p.originalHeadline || p.primaryRole;
  const bullets = (p.experience || []).flatMap((e) => e.bullets || []);
  const metricBullets = bullets.filter((b) => b.hasMetric).length;
  const boolTokens = p.recruiterIntelligence?.booleanTokens || [];
  const boolPct = boolTokens.length
    ? Math.round((boolTokens.filter((t) => t.matched).length / boolTokens.length) * 100)
    : 75;
  const clichePenalty = (p.recruiterIntelligence?.aiClicheAlerts?.length || 0) * 8;
  const scan6s = Math.max(45, Math.min(96, (headline.length >= 50 && headline.length <= 220 ? 84 : 68) + Math.min(12, (p.top5Skills?.length || 0) * 2)));
  const impactScore = Math.max(35, Math.min(96, 48 + metricBullets * 11));
  const authenticity = Math.max(50, Math.min(96, 92 - clichePenalty));
  const skillsFit = Math.max(45, Math.min(96, Math.round((Math.min(p.allSkills?.length || 0, 12) / 12) * 92)));
  const overallReadiness = Math.round((scan6s + boolPct + impactScore + authenticity + skillsFit) / 5);

  return {
    model: 'local-fallback',
    overallReadiness,
    signals: [
      {
        id: 'scan_6s',
        label: 'Probabilidad de clic en escaneo de 6s',
        kind: 'probability',
        value: scan6s,
        confidence: 86,
        verdict: scan6s >= 80 ? 'Titular claro y competitivo en resultados' : 'Refuerza el rol y especialidad en los primeros 70 caracteres'
      },
      {
        id: 'bool_match',
        label: 'Alineación con búsqueda booleana',
        kind: 'probability',
        value: boolPct,
        confidence: 88,
        verdict: `${boolPct}% de los términos clave presentes en el perfil`
      },
      {
        id: 'impact_rigor',
        label: 'Rigor de impacto cuantificado (XYZ)',
        kind: 'rubric',
        value: impactScore,
        confidence: 84,
        verdict: `${metricBullets} logros con métricas verificables detectados`
      },
      {
        id: 'authenticity',
        label: 'Voz auténtica (libre de clichés IA)',
        kind: 'rubric',
        value: authenticity,
        confidence: 87,
        verdict: clichePenalty === 0 ? 'Redacción concreta sin clichés genéricos' : 'Conviene reemplazar frases genéricas detectadas'
      },
      {
        id: 'skills_first',
        label: 'Cobertura Skills-First 2026',
        kind: 'probability',
        value: skillsFit,
        confidence: 85,
        verdict: `${p.allSkills?.length || 0} aptitudes activas en el Skills Graph`
      }
    ]
  };
}

export function rewriteProfileCopyLocally(params: {
  profile: LinkedInProfileSimulation;
  targetRole?: string;
  jobDescription?: string;
  customInstruction?: string;
  tone: CareerTone;
  lang: OutputLang;
}): {
  headlineVariants: { seoImpact: string; specialist: string; executive: string };
  optimizedAbout: string;
  openToRoles: string[];
  recruiterOutreachNote: string;
} {
  const p = params.profile;
  const isEn = params.lang === 'en';
  const role = params.targetRole?.trim() || p.primaryRole;
  const top3 = (p.top5Skills?.length ? p.top5Skills : p.allSkills || []).slice(0, 3);
  const top3Str = top3.join(' · ') || (isEn ? 'Strategy · Execution' : 'Estrategia · Ejecución');
  const noteHint = params.customInstruction?.trim() ? ` (${params.customInstruction.trim().slice(0, 55)})` : '';

  const headlineVariants = isEn
    ? {
        seoImpact: `${role} | ${top3Str} | Delivering measurable business and product impact`.slice(0, 220),
        specialist: `${role} — ${top3.join(', ')}${noteHint}`.slice(0, 220),
        executive: `${role} | Scaling high-impact teams, systems, and revenue outcomes`.slice(0, 220)
      }
    : {
        seoImpact: `${role} | ${top3Str} | Impulsando resultados medibles y ejecución de alto impacto`.slice(0, 220),
        specialist: `${role} — Especialista en ${top3.join(', ')}${noteHint}`.slice(0, 220),
        executive: `${role} | Liderazgo, estrategia y crecimiento medible en entornos digitales`.slice(0, 220)
      };

  const highlights = (p.experience || [])
    .flatMap((e) => e.bullets || [])
    .filter((b) => b.hasMetric)
    .slice(0, 3)
    .map((b) => `• ${b.optimized}`);

  const toneLead =
    params.tone === 'executive'
      ? (isEn ? `I lead initiatives and teams as ${role}, connecting technical execution with business ROI.` : `Lidero iniciativas y equipos como ${role}, conectando la ejecución con el impacto de negocio.`)
      : params.tone === 'technical'
      ? (isEn ? `As ${role}, I architect and ship reliable systems centered on ${top3Str}.` : `Como ${role}, diseño y entrego soluciones técnicas sólidas centradas en ${top3Str}.`)
      : (isEn ? `As ${role}, I help teams turn complex goals into concrete, measurable outcomes.` : `Como ${role}, ayudo a equipos a convertir objetivos complejos en resultados medibles.`);

  const optimizedAbout = [
    toneLead,
    params.customInstruction?.trim()
      ? (isEn ? `Current focus: ${params.customInstruction.trim()}.` : `Enfoque actual: ${params.customInstruction.trim()}.`)
      : '',
    highlights.length
      ? `${isEn ? 'Selected measurable impact:' : 'Impacto reciente comprobable:'}\n${highlights.join('\n')}`
      : '',
    `${isEn ? 'Core strengths:' : 'Especialidades clave:'} ${(p.top5Skills || p.allSkills || []).slice(0, 6).join(' · ')}.`,
    isEn
      ? `Open to conversations around ${role} roles and high-impact collaborations.`
      : `Abierto/a a conversar sobre oportunidades de ${role} y proyectos de alto impacto.`
  ]
    .filter(Boolean)
    .join('\n\n');

  const openToRoles = Array.from(new Set([role, ...(p.openToRoles || [])])).slice(0, 5);
  const recruiterOutreachNote = (
    isEn
      ? `Hi [Name], noticed you're hiring for ${role}. I bring +${p.yearsExperience || 2} yrs in ${top3Str} with measurable results. Happy to connect!`
      : `Hola [Nombre], vi que buscas talento para ${role}. Aporto +${p.yearsExperience || 2} años en ${top3Str} con logros medibles. ¡Encantado/a de conectar!`
  ).slice(0, 295);

  return { headlineVariants, optimizedAbout, openToRoles, recruiterOutreachNote };
}

export function enhanceExperienceLocally(params: {
  role: string;
  company: string;
  dates: string;
  location: string;
  rawNotes: string;
  targetRole?: string;
  tone: CareerTone;
  lang: OutputLang;
}): ExperienceItem {
  const isEn = params.lang === 'en';
  const rawLines = params.rawNotes
    .split(/\n+/)
    .map((l) => l.replace(/^[\s•●\-–—*]+/, '').trim())
    .filter((l) => l.length >= 6)
    .slice(0, 5);

  const verbs = isEn
    ? ['Led', 'Designed', 'Optimized', 'Delivered', 'Scaled']
    : ['Lideré', 'Diseñé', 'Optimicé', 'Implementé', 'Impulsé'];

  const bullets = (rawLines.length ? rawLines : [params.rawNotes.trim()]).map((line, i) => {
    const hasMetric = /(\d+\s*%|\$\s?\d+|\d+\s?(k|m|x)\b|\+\d+|\d+\s*(usuarios|clientes|personas|equipos|horas|días|meses|users|clients|teams))/i.test(line);
    const cleaned = line
      .replace(/^(responsable de|encargad[oa] de|apoyo en|ayud[eé] a|tareas de|responsible for|helped with)\s+/i, '')
      .trim();
    const startsWithVerb = /^(lider|diseñ|optimiz|implement|impuls|constru|desarroll|dirig|automatiz|reduj|increment|led|designed|built|optimized|delivered|scaled|automated)/i.test(cleaned);
    const optimized = startsWithVerb
      ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
      : `${verbs[i % verbs.length]} ${cleaned.charAt(0).toLowerCase() + cleaned.slice(1)}`;
    return {
      original: line,
      optimized,
      hasMetric,
      improved: optimized !== line,
      metricSuggestion: hasMetric
        ? ''
        : isEn
        ? 'Add a real metric (%, time saved, revenue, or scale).'
        : 'Agrega una cifra real (%, tiempo ahorrado, usuarios o impacto).'
    };
  });

  const textLower = norm(`${params.role} ${params.rawNotes} ${params.targetRole || ''}`);
  const allTrackSkills = Object.values(TRACK_CONFIG).flatMap((c) => c.kw);
  const linkedSkills = Array.from(
    new Set(allTrackSkills.filter((kw) => textLower.includes(norm(kw))))
  ).slice(0, 5);

  return {
    role: params.role,
    standardizedRole: params.role,
    company: params.company,
    dates: params.dates || (isEn ? 'Present' : 'Actualidad'),
    location: params.location || '',
    linkedSkills: linkedSkills.length ? linkedSkills : [params.role, isEn ? 'Execution' : 'Ejecución'],
    bullets
  };
}

export function generateLaunchPostAndInmailLocally(params: {
  profile: LinkedInProfileSimulation;
  goal: string;
  tone: CareerTone;
  lang: OutputLang;
}): {
  hook: string;
  body: string;
  hashtags: string[];
  inmailSubject: string;
  inmailMessage: string;
} {
  const p = params.profile;
  const isEn = params.lang === 'en';
  const top3 = (p.top5Skills?.length ? p.top5Skills : p.allSkills || []).slice(0, 3);
  const goalText = params.goal?.trim() || (isEn ? `exploring new ${p.primaryRole} opportunities` : `explorar nuevos retos como ${p.primaryRole}`);
  const firstAchievement = (p.experience || []).flatMap((e) => e.bullets || []).find((b) => b.hasMetric)?.optimized;

  const hook = isEn
    ? `After +${p.yearsExperience || 2} years working in ${top3.join(', ') || p.primaryRole}, I'm sharing what I'm focused on next:`
    : `Después de +${p.yearsExperience || 2} años trabajando en ${top3.join(', ') || p.primaryRole}, comparto mi siguiente paso profesional:`;

  const body = isEn
    ? [
        `Right now I'm focused on ${goalText}.`,
        firstAchievement ? `One recent milestone I'm proud of: ${firstAchievement}` : '',
        `If your team is looking for a ${p.primaryRole} focused on clear execution and measurable outcomes, feel free to reach out or share this post.`
      ]
        .filter(Boolean)
        .join('\n\n')
    : [
        `Actualmente estoy enfocado/a en ${goalText}.`,
        firstAchievement ? `Un logro reciente del que aprendí mucho: ${firstAchievement}` : '',
        `Si tu equipo busca un perfil de ${p.primaryRole} enfocado en ejecución clara e impacto real, escríbeme por mensaje directo o comparte esta publicación.`
      ]
        .filter(Boolean)
        .join('\n\n');

  const hashtags = Array.from(
    new Set(
      [p.primaryRole, ...top3]
        .map((s) => '#' + norm(s).replace(/[^a-z0-9]+/g, ''))
        .filter((h) => h.length > 2)
    )
  ).slice(0, 4);

  const inmailSubject = isEn
    ? `${p.primaryRole} role — quick question about your ${top3[0] || 'experience'}`
    : `Oportunidad de ${p.primaryRole} — me llamó la atención tu experiencia en ${top3[0] || p.primaryRole}`;

  const inmailMessage = isEn
    ? `Hi ${p.name.split(' ')[0]},\n\nI came across your profile while searching for a ${p.primaryRole} with hands-on experience in ${top3.join(' and ') || p.primaryRole}.${firstAchievement ? ` Your work where you "${firstAchievement}" stood out immediately.` : ''}\n\nWould you be open to a brief 15-minute intro call this week?\n\nBest regards,\nTalent Acquisition Team`
    : `Hola ${p.name.split(' ')[0]},\n\nEncontré tu perfil buscando un/a ${p.primaryRole} con experiencia comprobable en ${top3.join(' y ') || p.primaryRole}.${firstAchievement ? ` Me llamó especialmente la atención el impacto que lograste: "${firstAchievement}".` : ''}\n\n¿Tendrías 15 minutos esta semana para contarte sobre la vacante y el equipo?\n\nUn saludo,\nEquipo de Selección`;

  return { hook, body, hashtags, inmailSubject, inmailMessage };
}

export function generateBannerLocally(params: {
  role: string;
  track: string;
  skills: string[];
}): { dataUrl: string; mimeType: string } {
  const esc = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const title = esc(params.role || 'LinkedIn 2026').slice(0, 46);
  const pills = (params.skills || []).slice(0, 4).map(esc).join('  ·  ') || 'Skills-First  ·  Impacto Verificable';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 300" width="1200" height="300">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1f3a"/>
      <stop offset="55%" stop-color="#0a4a8f"/>
      <stop offset="100%" stop-color="#0f766e"/>
    </linearGradient>
    <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
      <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#ffffff" stroke-opacity="0.07" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="1200" height="300" fill="url(#bg)"/>
  <rect width="1200" height="300" fill="url(#grid)"/>
  <circle cx="1060" cy="48" r="150" fill="#38bdf8" fill-opacity="0.14"/>
  <circle cx="960" cy="280" r="180" fill="#2dd4bf" fill-opacity="0.12"/>
  <text x="84" y="138" fill="#ffffff" font-family="system-ui, -apple-system, sans-serif" font-size="40" font-weight="700">${title}</text>
  <text x="84" y="186" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="21" font-weight="500">${pills}</text>
</svg>`;
  const base64 = Buffer.from(svg, 'utf8').toString('base64');
  return {
    dataUrl: `data:image/svg+xml;base64,${base64}`,
    mimeType: 'image/svg+xml'
  };
}

