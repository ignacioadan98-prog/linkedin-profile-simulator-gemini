export type CareerTone = 'modern' | 'executive' | 'technical';
export type OutputLang = 'es' | 'en';

export interface ExperienceBullet {
  original: string;
  optimized: string;
  hasMetric: boolean;
  improved: boolean;
  metricSuggestion?: string;
}

export interface ExperienceItem {
  role: string;
  standardizedRole: string;
  company: string;
  dates: string;
  location: string;
  linkedSkills: string[];
  bullets: ExperienceBullet[];
}

export interface FeaturedCard {
  type: string;
  title: string;
  description: string;
}

export interface EducationItem {
  degree: string;
  institution: string;
  dates: string;
}

export interface LanguageItem {
  name: string;
  level: string;
}

export interface ScoreCriterion {
  label: string;
  score: number;
  max: number;
}

export interface AuditAction {
  status: 'ok' | 'warn';
  title: string;
  detail: string;
  actionId?: 'header' | 'about' | 'exp' | 'skills' | 'avatar' | 'banner';
}

export interface BooleanTokenMatch {
  term: string;
  matched: boolean;
  foundIn: string;
}

export interface ClicheAlert {
  phrase: string;
  reason: string;
  replacement: string;
}

export interface RecruiterIntelligence2026 {
  booleanSearchQuery: string;
  booleanTokens: BooleanTokenMatch[];
  titleStandardizationNote: string;
  aiClicheAlerts: ClicheAlert[];
  marketTrendsApplied: string[];
  recruiterOutreachNote: string;
  jobMatchSummary: string;
}

export interface LinkedInAudit {
  totalScore: number;
  tier: string;
  summary: string;
  breakdown: ScoreCriterion[];
  actions: AuditAction[];
}

export interface CalibratedSignal {
  id: string;
  label: string;
  kind: 'probability' | 'rubric';
  value: number;       // 0..100 percentage
  confidence: number;  // 0..100 percentage
  verdict: string;
}

export interface CalibratedScreening {
  model: string;
  overallReadiness: number;
  signals: CalibratedSignal[];
}

export interface LinkedInProfileSimulation {
  name: string;
  location: string;
  customSlug: string;
  hasMessyOriginalUrl: boolean;
  email: string;
  portfolioUrl: string;
  primaryRole: string;
  detectedTrack: string;
  yearsExperience: number;
  originalHeadline: string;
  headlineVariants: {
    seoImpact: string;
    specialist: string;
    executive: string;
  };
  openToRoles: string[];
  originalSummary: string;
  optimizedAbout: string;
  featuredSuggestions: FeaturedCard[];
  experience: ExperienceItem[];
  top5Skills: string[];
  allSkills: string[];
  missingKeywords2026: string[];
  education: EducationItem[];
  certifications: string[];
  languages: LanguageItem[];
  recruiterIntelligence: RecruiterIntelligence2026;
  audit: LinkedInAudit;
}

export interface DocumentItemSummary {
  filename: string;
  documentType: string;
  summary: string;
  keyFindings: string[];
  extractedMetrics: string[];
  topics: string[];
}

export interface StructuredDataItem {
  category: string;
  label: string;
  value: string;
  sourceFile: string;
}

export interface DocumentsAnalysisResult {
  overallSummary: string;
  keyPoints: string[];
  documents: DocumentItemSummary[];
  structuredData: StructuredDataItem[];
  suggestedQuestions: string[];
}

export interface DocumentCitation {
  filename: string;
  location: string;
  excerpt: string;
}

export interface DocumentQaAnswer {
  answer: string;
  citations: DocumentCitation[];
  notFoundInDocuments: boolean;
  followUpSuggestions: string[];
}

export interface GroundedSource {
  title: string;
  uri: string;
  domain: string;
}

export interface OptimizationReferencesResult {
  model: string;
  generatedAt: string;
  focusRole: string;
  summaryText: string;
  sections: {
    keywords: string[];
    headhunter: string[];
    linkedin: string[];
    cv: string[];
  };
  searchQueries: string[];
  sources: GroundedSource[];
}

export const LINKEDIN_PROFILE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'name',
    'location',
    'customSlug',
    'hasMessyOriginalUrl',
    'email',
    'portfolioUrl',
    'primaryRole',
    'detectedTrack',
    'yearsExperience',
    'originalHeadline',
    'headlineVariants',
    'openToRoles',
    'originalSummary',
    'optimizedAbout',
    'featuredSuggestions',
    'experience',
    'top5Skills',
    'allSkills',
    'missingKeywords2026',
    'education',
    'certifications',
    'languages',
    'recruiterIntelligence',
    'audit'
  ],
  properties: {
    name: { type: 'string', description: 'Nombre completo en Title Case.' },
    location: { type: 'string', description: 'Ciudad, País y modalidad si aplica.' },
    customSlug: { type: 'string', description: 'URL limpia sugerida: linkedin.com/in/nombre-apellido' },
    hasMessyOriginalUrl: { type: 'boolean' },
    email: { type: 'string' },
    portfolioUrl: { type: 'string' },
    primaryRole: { type: 'string', description: 'Título estándar más buscado por reclutadores para este perfil.' },
    detectedTrack: {
      type: 'string',
      enum: ['tech', 'data', 'product', 'design', 'marketing', 'sales', 'finance', 'people', 'general']
    },
    yearsExperience: { type: 'number' },
    originalHeadline: { type: 'string' },
    headlineVariants: {
      type: 'object',
      additionalProperties: false,
      required: ['seoImpact', 'specialist', 'executive'],
      properties: {
        seoImpact: { type: 'string', description: 'Titular SEO + Propuesta de valor (máx. 220 caracteres, primeros 70 con rol estándar y especialidad).' },
        specialist: { type: 'string', description: 'Titular Skills-First con stack y especialidad técnica (máx. 220 caracteres).' },
        executive: { type: 'string', description: 'Titular de liderazgo, alcance e impacto de negocio (máx. 220 caracteres).' }
      }
    },
    openToRoles: {
      type: 'array',
      items: { type: 'string' },
      description: '3 a 5 títulos estándar ideales para el filtro oculto Open to Work de LinkedIn Recruiter.'
    },
    originalSummary: { type: 'string' },
    optimizedAbout: {
      type: 'string',
      description: 'Sección Acerca de auténtica en primera persona (cero clichés genéricos de IA): 1) Gancho de 2 líneas (<240 chars antes de ...ver más), 2) Propuesta de valor concreta, 3) 3 logros con •, 4) Especialidades clave, 5) CTA claro.'
    },
    featuredSuggestions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'title', 'description'],
        properties: {
          type: { type: 'string' },
          title: { type: 'string' },
          description: { type: 'string' }
        }
      },
      description: '3 elementos de Proof of Work de alta conversión para Destacado.'
    },
    experience: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['role', 'standardizedRole', 'company', 'dates', 'location', 'linkedSkills', 'bullets'],
        properties: {
          role: { type: 'string', description: 'Título original del puesto.' },
          standardizedRole: { type: 'string', description: 'Título estándar equivalente para filtros de LinkedIn Recruiter (igual a role si ya es estándar).' },
          company: { type: 'string' },
          dates: { type: 'string' },
          location: { type: 'string' },
          linkedSkills: {
            type: 'array',
            items: { type: 'string' },
            description: '3 a 5 aptitudes vinculadas a este puesto para el Skills Graph de LinkedIn.'
          },
          bullets: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['original', 'optimized', 'hasMetric', 'improved', 'metricSuggestion'],
              properties: {
                original: { type: 'string' },
                optimized: { type: 'string', description: 'Reescritura XYZ con verbo de acción fuerte, natural y sin inventar cifras.' },
                hasMetric: { type: 'boolean' },
                improved: { type: 'boolean' },
                metricSuggestion: { type: 'string' }
              }
            }
          }
        }
      }
    },
    top5Skills: { type: 'array', items: { type: 'string' } },
    allSkills: { type: 'array', items: { type: 'string' } },
    missingKeywords2026: {
      type: 'array',
      items: { type: 'string' },
      description: '5 a 8 keywords actuales muy filtradas por recruiters (Skills-First / IA / herramientas modernas) ausentes en el CV.'
    },
    education: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['degree', 'institution', 'dates'],
        properties: {
          degree: { type: 'string' },
          institution: { type: 'string' },
          dates: { type: 'string' }
        }
      }
    },
    certifications: { type: 'array', items: { type: 'string' } },
    languages: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'level'],
        properties: {
          name: { type: 'string' },
          level: { type: 'string' }
        }
      }
    },
    recruiterIntelligence: {
      type: 'object',
      additionalProperties: false,
      required: [
        'booleanSearchQuery',
        'booleanTokens',
        'titleStandardizationNote',
        'aiClicheAlerts',
        'marketTrendsApplied',
        'recruiterOutreachNote',
        'jobMatchSummary'
      ],
      properties: {
        booleanSearchQuery: {
          type: 'string',
          description: 'Consulta booleana realista que un recruiter usa en LinkedIn Recruiter para encontrar este perfil, ej: ("Senior Full-Stack" OR "Software Engineer") AND ("TypeScript" OR "React") AND ("AWS" OR "Cloud").'
        },
        booleanTokens: {
          type: 'array',
          description: '6 a 8 términos clave de la búsqueda booleana indicando si hacen match en el perfil optimizado y dónde aparecen.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['term', 'matched', 'foundIn'],
            properties: {
              term: { type: 'string' },
              matched: { type: 'boolean' },
              foundIn: { type: 'string', description: 'Ej. "Titular + Experiencia", "Skills", o "Falta en el CV"' }
            }
          }
        },
        titleStandardizationNote: {
          type: 'string',
          description: 'Evaluación breve de si los títulos de puesto del CV son estándar y buscables en filtros de LinkedIn Recruiter.'
        },
        aiClicheAlerts: {
          type: 'array',
          description: 'Lista de frases pasivas o clichés genéricos detectados en el CV (o 1 recomendación preventiva si el CV es limpio) y su reemplazo auténtico.',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['phrase', 'reason', 'replacement'],
            properties: {
              phrase: { type: 'string' },
              reason: { type: 'string' },
              replacement: { type: 'string' }
            }
          }
        },
        marketTrendsApplied: {
          type: 'array',
          items: { type: 'string' },
          description: '3 a 5 tendencias de reclutamiento 2026 aplicadas al perfil (Skills-First, LinkedIn Hiring Assistant, Proof of Work, Anti-cliché IA, Títulos estándar).'
        },
        recruiterOutreachNote: {
          type: 'string',
          description: 'Mensaje breve (máx. 295 caracteres) listo para enviar a un recruiter o hiring manager al conectar, basado en el perfil real.'
        },
        jobMatchSummary: {
          type: 'string',
          description: 'Si se entregó una vacante (Job Description), resume el ajuste y brechas clave; si no, resume el encaje con la demanda actual del mercado para su rol.'
        }
      }
    },
    audit: {
      type: 'object',
      additionalProperties: false,
      required: ['totalScore', 'tier', 'summary', 'breakdown', 'actions'],
      properties: {
        totalScore: { type: 'number' },
        tier: { type: 'string' },
        summary: { type: 'string' },
        breakdown: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['label', 'score', 'max'],
            properties: {
              label: { type: 'string' },
              score: { type: 'number' },
              max: { type: 'number' }
            }
          }
        },
        actions: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['status', 'title', 'detail', 'actionId'],
            properties: {
              status: { type: 'string', enum: ['ok', 'warn'] },
              title: { type: 'string' },
              detail: { type: 'string' },
              actionId: { type: 'string', enum: ['header', 'about', 'exp', 'skills', 'avatar', 'banner'] }
            }
          }
        }
      }
    }
  }
} as const;

export const REWRITE_SECTION_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['headlineVariants', 'optimizedAbout', 'openToRoles', 'recruiterOutreachNote'],
  properties: {
    headlineVariants: {
      type: 'object',
      additionalProperties: false,
      required: ['seoImpact', 'specialist', 'executive'],
      properties: {
        seoImpact: { type: 'string' },
        specialist: { type: 'string' },
        executive: { type: 'string' }
      }
    },
    optimizedAbout: { type: 'string' },
    openToRoles: { type: 'array', items: { type: 'string' } },
    recruiterOutreachNote: { type: 'string' }
  }
} as const;

export const ENHANCE_EXPERIENCE_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['role', 'standardizedRole', 'company', 'dates', 'location', 'linkedSkills', 'bullets'],
  properties: {
    role: { type: 'string', description: 'Título original indicado.' },
    standardizedRole: { type: 'string', description: 'Título estándar más buscado en filtros de LinkedIn Recruiter.' },
    company: { type: 'string' },
    dates: { type: 'string' },
    location: { type: 'string' },
    linkedSkills: {
      type: 'array',
      items: { type: 'string' },
      description: '3 a 5 competencias Skills-First vinculadas a este puesto.'
    },
    bullets: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'optimized', 'hasMetric', 'improved', 'metricSuggestion'],
        properties: {
          original: { type: 'string' },
          optimized: { type: 'string', description: 'Logro reescrito con fórmula XYZ y verbo de acción fuerte sin inventar cifras.' },
          hasMetric: { type: 'boolean' },
          improved: { type: 'boolean' },
          metricSuggestion: { type: 'string' }
        }
      }
    }
  }
} as const;

export const LAUNCH_POST_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['hook', 'body', 'hashtags', 'inmailSubject', 'inmailMessage'],
  properties: {
    hook: { type: 'string', description: 'Gancho de 1-2 líneas auténtico y sin clichés para captar atención en el feed.' },
    body: { type: 'string', description: 'Cuerpo de la publicación de LinkedIn (120-220 palabras, tono humano, evidencia concreta y CTA).' },
    hashtags: {
      type: 'array',
      items: { type: 'string' },
      description: '3 a 5 hashtags relevantes sin spam.'
    },
    inmailSubject: { type: 'string', description: 'Asunto conciso (≤65 caracteres) para un mensaje InMail de reclutador.' },
    inmailMessage: { type: 'string', description: 'Mensaje InMail realista que un reclutador enviaría a este candidato destacando su encaje real.' }
  }
} as const;
