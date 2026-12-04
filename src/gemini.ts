import { GoogleGenAI } from '@google/genai';
import {
  LINKEDIN_PROFILE_JSON_SCHEMA,
  REWRITE_SECTION_JSON_SCHEMA,
  type CalibratedScreening,
  type CalibratedSignal,
  type CareerTone,
  type LinkedInProfileSimulation,
  type OutputLang
} from './schema.js';

export const ANALYSIS_MODEL = 'gemini-4-hydrogen';
export const SCREENING_MODEL = 'gemini-decision-1';
export const BANNER_MODEL = 'gemini-nano-banana-2.1';

function getClient(apiVersion?: 'v1' | 'v1beta'): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return apiVersion ? new GoogleGenAI({ apiKey, apiVersion }) : new GoogleGenAI({ apiKey });
}

export interface AnalyzeCvOptions {
  fileBuffer?: Buffer;
  mimeType?: string;
  cvText?: string;
  targetRole?: string;
  jobDescription?: string;
  tone: CareerTone;
  lang: OutputLang;
}

const SYSTEM_INSTRUCTION_PROFILE = `Eres un especialista senior en Talent Sourcing, LinkedIn Recruiter / Hiring Assistant (2026) y marca personal basada en evidencia.
Tu misión es leer el CV de una persona (PDF nativo/escaneado, imagen o texto) y transformar su trayectoria en un perfil de LinkedIn optimizado según las TENDENCIAS REALES que usan hoy los reclutadores para encontrar candidatos:

1. SKILLS-FIRST HIRING Y SKILLS GRAPH: Los reclutadores filtran por competencias específicas vinculadas a cada experiencia (no solo listadas al final). Vincula 3-5 aptitudes concretas por puesto y destaca las Top 5 en Acerca de.
2. BÚSQUEDA BOOLEANA Y TÍTULOS ESTÁNDAR: Los recruiters buscan con cadenas booleanas y filtros de título estándar. Genera la consulta booleana real para su rol objetivo, evalúa qué términos hacen match y sugiere el título estándar (standardizedRole) si el CV tiene nombres internos poco buscables.
3. LINKEDIN HIRING ASSISTANT (MATCH SEMÁNTICO): Optimiza titular (≤220 caracteres, primeros 70 visibles en móvil y tarjetas de búsqueda) y Acerca de (<240 caracteres antes de "...ver más") con lenguaje claro, contexto de dominio y escala real. Si el usuario provee una vacante (Job Description), alinea vocabulario y analiza brechas reales sin mentir.
4. ANTI-CLICHÉ IA Y PROOF OF WORK: En 2026 los recruiters descartan perfiles llenos de clichés genéricos de IA ("apasionado por la innovación", "orientado a resultados", "proactivo", "aprovechando tecnologías de vanguardia"). Escribe en tono humano, concreto y verificable; detecta frases pasivas o genéricas del CV en aiClicheAlerts y propón Proof of Work tangible en Destacado.
5. FIDELIDAD HONESTA: NUNCA inventes empresas, fechas, títulos, certificaciones ni métricas falsas. Si un logro carece de cifras, mejora su verbo de acción (Lideré, Diseñé, Optimicé, Impulsé), marca hasMetric=false y da una sugerencia concreta en metricSuggestion.
6. AUDITORÍA DE 6 CRITERIOS (suma de máximos = 100):
   - Titular & SEO Booleano (max 20)
   - Impacto cuantificado / Proof of Work (max 22)
   - Acerca de (Gancho + Cero clichés IA + CTA) (max 18)
   - Alineación Skills-First 2026 (max 18)
   - Completitud y Títulos estándar (max 12)
   - Claridad y voz auténtica (max 10)
   totalScore DEBE ser exactamente la suma de los 6 scores.`;

export async function analyzeCvWithGemini(options: AnalyzeCvOptions): Promise<LinkedInProfileSimulation> {
  const ai = getClient();

  const toneDescriptions: Record<CareerTone, string> = {
    modern: 'Profesional cercano, claro, humano y orientado a evidencia real.',
    executive: 'Ejecutivo, estratégico, enfocado en alcance de negocio, liderazgo y ROI.',
    technical: 'Especialista técnico, preciso en arquitectura, stack, sistemas y profundidad.'
  };

  const promptParts = [
    `Analiza este CV y genera la simulación completa de perfil de LinkedIn alineada a tendencias de reclutadores 2026.`,
    `Idioma de salida: ${options.lang === 'en' ? 'English (en)' : 'Español (es)'}.`,
    `Tono deseado: ${toneDescriptions[options.tone]}`,
    options.targetRole?.trim()
      ? `Rol objetivo indicado por la persona: "${options.targetRole.trim()}".`
      : `Detecta automáticamente el rol objetivo más competitivo y buscado según su trayectoria.`,
    options.jobDescription?.trim()
      ? `VACANTE OBJETIVO (Job Description) para alinear keywords y evaluar encaje real:\n${options.jobDescription.trim().slice(0, 3500)}`
      : `No se adjuntó vacante específica; evalúa el ajuste contra los estándares actuales de LinkedIn Recruiter para su rol.`
  ];

  const promptText = promptParts.join('\n\n');
  const inputBlocks: Array<Record<string, unknown>> = [];

  if (options.fileBuffer && options.mimeType === 'application/pdf') {
    inputBlocks.push({
      type: 'document',
      data: options.fileBuffer.toString('base64'),
      mime_type: 'application/pdf'
    });
    inputBlocks.push({ type: 'text', text: promptText });
  } else if (options.fileBuffer && options.mimeType?.startsWith('image/')) {
    inputBlocks.push({
      type: 'image',
      data: options.fileBuffer.toString('base64'),
      mime_type: options.mimeType
    });
    inputBlocks.push({ type: 'text', text: promptText });
  } else if (options.cvText?.trim()) {
    inputBlocks.push({
      type: 'text',
      text: `${promptText}\n\n--- CONTENIDO DEL CV ---\n${options.cvText.trim()}`
    });
  } else {
    throw new Error('No se proporcionó archivo ni texto de CV para analizar.');
  }

  const interaction = await ai.interactions.create({
    model: ANALYSIS_MODEL,
    system_instruction: SYSTEM_INSTRUCTION_PROFILE,
    input: inputBlocks as never,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: LINKEDIN_PROFILE_JSON_SCHEMA as unknown as Record<string, unknown>
    }
  });

  const rawJson = interaction.output_text;
  if (!rawJson) {
    throw new Error('Gemini no devolvió contenido estructurado para el CV.');
  }

  return JSON.parse(rawJson) as LinkedInProfileSimulation;
}

/**
 * Calibrated Recruiter Screening using Gemini Decisions API (gemini-decision-1, v1beta).
 * Evaluates 6 real 2026 recruiter screening questions in one fast pass with calibrated probabilities.
 */
export async function evaluateRecruiterDecisions(params: {
  profile: LinkedInProfileSimulation;
  targetRole?: string;
  jobDescription?: string;
}): Promise<CalibratedScreening | null> {
  try {
    const ai = getClient('v1beta');
    const p = params.profile;

    const profileSnapshot = [
      `TARGET ROLE: ${params.targetRole?.trim() || p.primaryRole}`,
      params.jobDescription?.trim() ? `TARGET JOB DESCRIPTION:\n${params.jobDescription.trim().slice(0, 1800)}` : '',
      `LINKEDIN PROFILE SIMULATION:`,
      `Name: ${p.name}`,
      `Location: ${p.location}`,
      `Headline: ${p.headlineVariants?.seoImpact || p.originalHeadline}`,
      `About:\n${p.optimizedAbout}`,
      `Top 5 Skills: ${(p.top5Skills || []).join(', ')}`,
      `All Skills: ${(p.allSkills || []).join(', ')}`,
      `Experience:\n${(p.experience || [])
        .map(
          (e) =>
            `- ${e.standardizedRole || e.role} @ ${e.company} (${e.dates}) [Skills: ${(e.linkedSkills || []).join(', ')}]\n` +
            (e.bullets || []).map((b) => `  * ${b.optimized}`).join('\n')
        )
        .join('\n')}`
    ]
      .filter(Boolean)
      .join('\n\n');

    const result = await ai.decisions.create({
      model: SCREENING_MODEL,
      input: profileSnapshot,
      questions: {
        passes_6s_scan: {
          type: 'noul',
          instructions:
            'Would a senior technical/corporate recruiter scanning LinkedIn Recruiter search results for 6 seconds immediately understand this candidate’s role, seniority, and value proposition and click to view the full profile?'
        },
        avoids_ai_cliches: {
          type: 'noul',
          instructions:
            'Does the profile read as authentic, specific, and evidence-backed while avoiding generic AI-generated buzzwords (e.g., "results-driven passionate visionary leveraging cutting-edge synergies")?'
        },
        searchable_titles: {
          type: 'noul',
          instructions:
            'Are the candidate’s headline and experience titles standardized, industry-recognized titles that match standard LinkedIn Recruiter title filters and Boolean queries?'
        },
        quantified_impact: {
          type: 'score',
          instructions: 'Rate the strength of quantified, verifiable impact and proof of work across the experience bullets.',
          criteria: [
            '0: No concrete achievements or metrics; purely generic task lists.',
            '1: Minimal specificity; mostly duties with little measurable outcome.',
            '2: Some specific deliverables and 1-2 concrete metrics or scope indicators.',
            '3: Strong action-oriented achievements with multiple quantified metrics (%, $, scale, users).',
            '4: Top-decile proof of work: consistent quantified business/technical impact across roles.'
          ]
        },
        skills_first_alignment: {
          type: 'score',
          instructions:
            'Rate how well the profile aligns with 2026 Skills-First hiring and LinkedIn Hiring Assistant semantic matching for the target role (and target job description if provided).',
          criteria: [
            '0: Very poor keyword and skill alignment for the target role.',
            '1: Basic skills listed but missing critical modern domain keywords or role links.',
            '2: Solid core skills present, with moderate gaps in modern/2026 tooling or role linkage.',
            '3: Strong Skills-First alignment with modern stack/domain keywords tied directly to experience.',
            '4: Exceptional Skills-First and semantic alignment; immediately ranks high in recruiter filters.'
          ]
        }
      }
    });

    const answers = result.answers || {};
    const signals: CalibratedSignal[] = [];

    const pushNoul = (id: string, label: string, okText: string, warnText: string) => {
      const a = answers[id];
      if (a && a.type === 'noul') {
        const pct = Math.round(a.noul * 100);
        signals.push({
          id,
          label,
          kind: 'probability',
          value: pct,
          confidence: Math.round(a.confidence * 100),
          verdict: pct >= 70 ? okText : warnText
        });
      }
    };

    const pushScore = (id: string, label: string) => {
      const a = answers[id];
      if (a && a.type === 'score') {
        const pct = Math.round((a.score / 4) * 100);
        signals.push({
          id,
          label,
          kind: 'rubric',
          value: pct,
          confidence: Math.round(a.confidence * 100),
          verdict: `${a.score.toFixed(1)}/4.0`
        });
      }
    };

    pushNoul('passes_6s_scan', 'Filtro de 6 segundos (Recruiter)', 'Alta probabilidad de clic', 'Refuerza el gancho del titular');
    pushNoul('avoids_ai_cliches', 'Autenticidad (Anti-cliché IA)', 'Voz humana y específica', 'Suena algo genérico');
    pushNoul('searchable_titles', 'Títulos buscables (Filtros)', 'Estándar y filtrables', 'Estandarizar títulos');
    pushScore('quantified_impact', 'Impacto cuantificado & Proof of Work');
    pushScore('skills_first_alignment', 'Alineación Skills-First 2026');

    if (signals.length === 0) return null;

    const overallReadiness = Math.round(signals.reduce((acc, s) => acc + s.value, 0) / signals.length);
    return {
      model: SCREENING_MODEL,
      overallReadiness,
      signals
    };
  } catch (err) {
    console.warn('[gemini-decision-1 fallback]', err instanceof Error ? err.message : err);
    return null;
  }
}

export interface RewriteSectionOptions {
  profile: LinkedInProfileSimulation;
  targetRole?: string;
  jobDescription?: string;
  tone: CareerTone;
  lang: OutputLang;
}

export async function rewriteProfileCopyWithGemini(options: RewriteSectionOptions) {
  const ai = getClient();

  const toneDescriptions: Record<CareerTone, string> = {
    modern: 'Profesional cercano, claro, humano y sin clichés de IA',
    executive: 'Ejecutivo, estratégico y orientado a impacto de negocio',
    technical: 'Especialista técnico con foco en arquitectura, stack y profundidad'
  };

  const compactContext = {
    name: options.profile.name,
    primaryRole: options.targetRole?.trim() || options.profile.primaryRole,
    yearsExperience: options.profile.yearsExperience,
    topSkills: options.profile.allSkills.slice(0, 12),
    originalSummary: options.profile.originalSummary,
    highlights: options.profile.experience.slice(0, 3).map((e) => ({
      role: e.standardizedRole || e.role,
      company: e.company,
      bullets: e.bullets.slice(0, 3).map((b) => b.optimized)
    }))
  };

  const interaction = await ai.interactions.create({
    model: ANALYSIS_MODEL,
    system_instruction:
      'Reescribe las 3 variantes de Titular (máx. 220 caracteres, primeros 70 con rol y especialidad), la sección Acerca de (primera persona auténtica, cero clichés IA, gancho <240 chars + logros con • + CTA), los roles objetivo y una nota breve de contacto a recruiters (≤295 chars). Nunca inventes métricas ni experiencia.',
    input: [
      `Idioma: ${options.lang === 'en' ? 'English' : 'Español'}.`,
      `Tono: ${toneDescriptions[options.tone]}.`,
      `Rol objetivo: ${compactContext.primaryRole}.`,
      options.jobDescription?.trim() ? `Vacante objetivo:\n${options.jobDescription.trim().slice(0, 2200)}` : '',
      `Datos del perfil:\n${JSON.stringify(compactContext)}`
    ]
      .filter(Boolean)
      .join('\n\n'),
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: REWRITE_SECTION_JSON_SCHEMA as unknown as Record<string, unknown>
    }
  });

  if (!interaction.output_text) {
    throw new Error('Gemini no devolvió texto reescrito.');
  }

  return JSON.parse(interaction.output_text) as {
    headlineVariants: LinkedInProfileSimulation['headlineVariants'];
    optimizedAbout: string;
    openToRoles: string[];
    recruiterOutreachNote: string;
  };
}

export async function generateBannerWithGemini(params: {
  role: string;
  track: string;
  skills: string[];
  styleHint?: string;
}): Promise<{ dataUrl: string; mimeType: string }> {
  const ai = getClient();

  const prompt = [
    `Create a sleek, ultra-clean modern LinkedIn profile cover banner background image for a ${params.role} specializing in ${params.track}.`,
    `Visual style: ${params.styleHint || 'minimalist editorial geometric lighting, deep navy and cobalt blue subtle gradients, soft architectural depth, refined executive aesthetic'}.`,
    `Composition rule: leave calm clean negative space on the lower-left (where the circular profile photo overlaps) and subtle visual interest toward the right.`,
    `IMPORTANT: Do NOT include any text, letters, words, logos, watermarks, or human faces.`
  ].join(' ');

  const interaction = await ai.interactions.create({
    model: BANNER_MODEL,
    input: prompt,
    store: false,
    response_format: {
      type: 'image',
      aspect_ratio: '16:9',
      image_size: '1K'
    }
  });

  const img = interaction.output_image;
  if (!img || !img.data) {
    throw new Error('Nano Banana 2.1 no devolvió ninguna imagen de banner.');
  }

  const mimeType = img.mime_type || 'image/png';
  return {
    mimeType,
    dataUrl: `data:${mimeType};base64,${img.data}`
  };
}
