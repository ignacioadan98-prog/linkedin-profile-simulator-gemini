import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTextFromDocx } from './docx.js';
import {
  ANALYSIS_MODEL,
  BANNER_MODEL,
  SCREENING_MODEL,
  analyzeCvWithGemini,
  createProfileFromScratchWithGemini,
  enhanceExperienceWithGemini,
  evaluateRecruiterDecisions,
  generateBannerWithGemini,
  generateLaunchPostAndInmailWithGemini,
  rewriteProfileCopyWithGemini
} from './gemini.js';
import {
  analyzeCvLocally,
  createProfileFromScratchLocally,
  enhanceExperienceLocally,
  evaluateRecruiterDecisionsLocally,
  extractPdfTextWithPdfJs,
  generateBannerLocally,
  generateLaunchPostAndInmailLocally,
  rewriteProfileCopyLocally
} from './localAnalyzer.js';
import type { CareerTone, LinkedInProfileSimulation, OutputLang } from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

const app = express();
const PORT = 3000;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'"
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), microphone=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  next();
});

app.use(express.json({ limit: '4mb' }));
app.use(express.static(publicDir));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
});

const SAMPLE_CVS: Record<string, { label: string; filename: string; text: string }> = {
  tech: {
    label: 'Sofía Mendoza · Full-Stack & AI Engineer',
    filename: 'CV_Sofia_Mendoza_FullStack.pdf',
    text: `SOFÍA MENDOZA RUIZ
Desarrolladora Full-Stack
Madrid, España | sofia.mendoza@ejemplo.com | github.com/sofiamendoza | linkedin.com/in/sofia-mendoza-98431a2b

PERFIL
Profesional apasionada y proactiva con 5 años de experiencia desarrollando aplicaciones web escalables y APIs en entornos cloud. Orientada a resultados, aprovechando tecnologías de vanguardia e inteligencia artificial en productos SaaS.

EXPERIENCIA LABORAL
Programadora Senior Web | NovaCloud SaaS | Ene 2023 - Actualidad | Madrid (Híbrido)
- Lideré la migración del frontend monolítico a React, TypeScript y Next.js, reduciendo el tiempo de carga (LCP) en 48%.
- Diseñé e implementé un asistente conversacional con RAG usado por más de 18,000 usuarios activos mensuales.
- Responsable de la arquitectura de microservicios en Node.js y PostgreSQL sobre AWS, logrando 99.95% de disponibilidad.
- Mentoría técnica a 4 desarrolladores junior y automatización de pipelines CI/CD con GitHub Actions y Docker.

Full-Stack Developer | FinTrack Iberia | Mar 2020 - Dic 2022 | Madrid
- Desarrollé el portal de conciliación financiera en React y Node.js reduciendo el trabajo manual de operaciones en 35%.
- Encargada de la integración de pasarelas de pago y webhooks procesando +$2.4M USD mensuales.
- Implementé pruebas automatizadas con Jest y Playwright disminuyendo bugs en producción en un 60%.

EDUCACIÓN
Grado en Ingeniería Informática | Universidad Politécnica de Madrid | 2015 - 2019

CERTIFICACIONES
AWS Certified Solutions Architect – Associate (2024)
Meta Front-End Developer Professional Certificate (2022)

HABILIDADES
TypeScript, JavaScript, React, Next.js, Node.js, Python, PostgreSQL, SQL, AWS, Docker, CI/CD, REST APIs, GraphQL, Testing, Tailwind CSS, Git, IA Generativa

PROYECTOS
OpenDocs AI: Motor open-source de búsqueda semántica sobre documentación técnica con +420 estrellas en GitHub.

IDIOMAS
Español (Nativo)
Inglés (C1 Avanzado)`
  },
  product: {
    label: 'Diego Ramírez · Senior Product Manager',
    filename: 'CV_Diego_Ramirez_PM.docx',
    text: `DIEGO RAMÍREZ CASTILLO
Product Manager B2B SaaS
Ciudad de México, México | diego.ramirez@ejemplo.com | linkedin.com/in/diego-ramirez-pm

RESUMEN PROFESIONAL
Product Manager con 6 años de experiencia liderando productos fintech y SaaS B2B en Latinoamérica. Enfocado en product discovery continuo, crecimiento guiado por producto (PLG) y alineación entre negocio, diseño e ingeniería.

EXPERIENCIA PROFESIONAL
Líder de Producto Digital | KobraPay Fintech | Feb 2022 - Actualidad | CDMX (Remoto)
- Lideré el rediseño del flujo de onboarding B2B incrementando la activación de comercios en 34% en 2 trimestres.
- Definí el roadmap trimestral y OKRs de 2 squads (14 personas), lanzando la línea de cobros recurrentes que generó $1.8M USD en ARR adicional.
- Implementé experimentación A/B y analítica de embudo en Amplitude y SQL, reduciendo el churn temprano en 22%.

Product Owner | LogiMove Tech | Jun 2019 - Ene 2022 | Ciudad de México
- Responsable de gestionar el backlog de la plataforma logística para +450 clientes empresariales en México y Colombia.
- Apoyo en el lanzamiento de la app móvil para conductores reduciendo tiempos de entrega fallida en 19%.
- Coordiné entrevistas con 60+ usuarios para priorizar funcionalidades clave junto a UX Research.

EDUCACIÓN
Licenciatura en Administración y Negocios Digitales | Tecnológico de Monterrey | 2014 - 2018

CERTIFICACIONES
Product Management Certificate – Reforge (2024)
Professional Scrum Product Owner I (PSPO I)

HABILIDADES
Product Management, Product Discovery, Roadmap, OKRs, Product Analytics, Amplitude, SQL, A/B Testing, Scrum, Jira, Figma, SaaS, B2B, Go-to-Market, Stakeholder Management, PLG

IDIOMAS
Español (Nativo)
Inglés (C1 Fluido)
Portugués (B1 Intermedio)`
  },
  marketing: {
    label: 'Camila Torres · Growth & Marketing Lead',
    filename: 'CV_Camila_Torres_Growth.pdf',
    text: `CAMILA TORRES VALENCIA
Especialista en Marketing Digital & Growth
Bogotá, Colombia | camila.torres@ejemplo.com | https://camilatorres.portfolio.example

PERFIL PROFESIONAL
Profesional dinámica y orientada a resultados de Growth y Performance Marketing con 4 años de experiencia escalando adquisición y retención para startups e-commerce y edtech en LATAM y España.

EXPERIENCIA LABORAL
Growth Marketing Lead | Eduspark LATAM | May 2023 - Actualidad | Bogotá (Remoto)
- Escalamos la generación de leads calificados en 145% optimizando campañas en Meta Ads, Google Ads y LinkedIn Ads con presupuesto mensual de $45K USD.
- Reduje el CAC en 28% mediante pruebas CRO en landing pages y automatizaciones de nurturing en HubSpot.
- Implementé el modelo de atribución en GA4 y Looker Studio para visibilidad semanal de ROI y LTV.

Digital Marketing Specialist | ModaViva E-commerce | Ene 2021 - Abr 2023 | Bogotá
- Encargada de las campañas de email marketing y CRM que aportaron el 24% de los ingresos recurrentes de la tienda Shopify.
- Responsable de la estrategia SEO logrando posicionar 35 keywords transaccionales en top 3 de Google y aumentando el tráfico orgánico en 90%.

EDUCACIÓN
Profesional en Mercadeo y Publicidad | Universidad de los Andes | 2016 - 2020

CERTIFICACIONES
Google Analytics 4 (GA4) Certification
HubSpot Inbound Marketing & Revenue Operations

HABILIDADES
Growth Marketing, Performance Marketing, Meta Ads, Google Ads, LinkedIn Ads, GA4, SEO, CRO, HubSpot, CRM, Email Marketing, Shopify, Looker, Copywriting, CAC / LTV

IDIOMAS
Español (Nativo)
Inglés (B2 Intermedio Alto)`
  }
};

function parseTone(val: unknown): CareerTone {
  return val === 'executive' || val === 'technical' ? val : 'modern';
}

function parseLang(val: unknown): OutputLang {
  return val === 'en' ? 'en' : 'es';
}

function handleGeminiError(res: Response, err: unknown, errorCode: string, contextLabel: string) {
  const rawBody = typeof (err as { body?: unknown })?.body === 'string' ? (err as { body: string }).body : '';
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error ? err.message : `Error inesperado en ${contextLabel}.`;

  if (message === 'GEMINI_API_KEY_MISSING') {
    res.status(503).json({
      error: 'GEMINI_API_KEY_MISSING',
      message: 'El servicio de IA no tiene una clave configurada. Verifica GEMINI_API_KEY en Settings > Secrets.'
    });
    return;
  }
  if (status === 401 || status === 403 || rawBody.includes('API_KEY_INVALID') || rawBody.includes('PERMISSION_DENIED')) {
    res.status(401).json({
      error: 'GEMINI_API_KEY_INVALID',
      message: 'La clave de Gemini API no tiene permisos o no es válida. Verifica la clave en Settings > Secrets.'
    });
    return;
  }
  if (status === 429 || rawBody.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      error: 'GEMINI_QUOTA_EXCEEDED',
      message: 'Se alcanzó el límite de cuota o el modelo requiere una clave con facturación activa en Settings > Secrets.'
    });
    return;
  }
  console.error(`[${errorCode}]`, rawBody || err);
  res.status(500).json({
    error: errorCode,
    message: `No se pudo completar ${contextLabel}: ${message}`
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    models: {
      analysis: ANALYSIS_MODEL,
      screening: SCREENING_MODEL,
      banner: BANNER_MODEL
    }
  });
});

app.get('/api/samples', (_req: Request, res: Response) => {
  const list = Object.entries(SAMPLE_CVS).map(([id, item]) => ({
    id,
    label: item.label,
    filename: item.filename
  }));
  res.json({ samples: list });
});

app.post('/api/analyze-cv', upload.single('cv'), async (req: Request, res: Response) => {
  try {
    const tone = parseTone(req.body?.tone);
    const lang = parseLang(req.body?.lang);
    const targetRole = typeof req.body?.targetRole === 'string' ? req.body.targetRole.slice(0, 120) : '';
    const jobDescription = typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 4000) : '';
    const sampleId = typeof req.body?.sampleId === 'string' ? req.body.sampleId : '';

    let fileBuffer: Buffer | undefined;
    let mimeType: string | undefined;
    let cvText: string | undefined;
    let sourceName = 'CV pegado';

    if (req.file) {
      sourceName = req.file.originalname;
      const ext = path.extname(req.file.originalname).toLowerCase();
      const rawMime = req.file.mimetype;

      if (ext === '.pdf' || rawMime === 'application/pdf') {
        fileBuffer = req.file.buffer;
        mimeType = 'application/pdf';
      } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext) || rawMime.startsWith('image/')) {
        fileBuffer = req.file.buffer;
        mimeType = rawMime.startsWith('image/')
          ? rawMime
          : `image/${ext.replace('.', '') === 'jpg' ? 'jpeg' : ext.replace('.', '')}`;
      } else if (ext === '.docx' || rawMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        cvText = extractTextFromDocx(req.file.buffer);
      } else if (['.txt', '.md', '.rtf', '.json'].includes(ext) || rawMime.startsWith('text/')) {
        cvText = req.file.buffer.toString('utf8');
      } else {
        res.status(400).json({
          error: 'UNSUPPORTED_FORMAT',
          message: 'Formato no soportado. Sube un CV en PDF, DOCX, PNG/JPG, TXT o Markdown.'
        });
        return;
      }
    } else if (sampleId && SAMPLE_CVS[sampleId]) {
      sourceName = `${SAMPLE_CVS[sampleId].filename} (Ejemplo)`;
      cvText = SAMPLE_CVS[sampleId].text;
    } else if (typeof req.body?.cvText === 'string' && req.body.cvText.trim().length >= 30) {
      cvText = req.body.cvText.trim();
      sourceName = 'Texto de CV pegado';
    } else {
      res.status(400).json({
        error: 'MISSING_CV',
        message: 'Adjunta un archivo de CV o pega al menos unas líneas de tu experiencia.'
      });
      return;
    }

    try {
      const profile = await analyzeCvWithGemini({
        fileBuffer,
        mimeType,
        cvText,
        targetRole,
        jobDescription,
        tone,
        lang
      });

      const calibratedScreening =
        (await evaluateRecruiterDecisions({
          profile,
          targetRole,
          jobDescription
        })) || evaluateRecruiterDecisionsLocally({ profile, targetRole, jobDescription });

      res.json({
        sourceName,
        fallback: false,
        models: {
          analysis: ANALYSIS_MODEL,
          screening: calibratedScreening ? SCREENING_MODEL : null
        },
        profile,
        calibratedScreening
      });
      return;
    } catch (geminiErr: unknown) {
      console.warn('[analyze-cv] Gemini unavailable, using local fallback:', geminiErr instanceof Error ? geminiErr.message : String(geminiErr));

      let localText = cvText?.trim() || '';
      if (!localText && fileBuffer && mimeType === 'application/pdf') {
        try {
          localText = await extractPdfTextWithPdfJs(fileBuffer);
        } catch (pdfErr) {
          console.warn('[analyze-cv] PDF.js extraction failed:', pdfErr instanceof Error ? pdfErr.message : String(pdfErr));
        }
      }

      if (!localText || localText.length < 20) {
        res.status(422).json({
          error: 'LOCAL_EXTRACTION_EMPTY',
          message:
            mimeType?.startsWith('image/')
              ? 'El modo de respaldo local no procesa imágenes escaneadas. Sube tu CV en PDF con texto, DOCX o TXT, o configura una GEMINI_API_KEY válida.'
              : 'No se pudo extraer texto legible del documento en modo local. Prueba pegar el texto de tu CV o subir un PDF/DOCX con texto seleccionable.'
        });
        return;
      }

      const { profile, calibratedScreening } = analyzeCvLocally({
        cvText: localText,
        targetRole,
        jobDescription,
        tone,
        lang
      });

      res.json({
        sourceName: `${sourceName} · Modo local`,
        fallback: true,
        models: {
          analysis: 'local-fallback',
          screening: 'local-fallback'
        },
        profile,
        calibratedScreening
      });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'ANALYSIS_FAILED', 'el análisis del CV');
  }
});

app.post('/api/create-profile', async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 100) : '';
    const currentRole = typeof req.body?.currentRole === 'string' ? req.body.currentRole.trim().slice(0, 120) : '';
    const background = typeof req.body?.background === 'string' ? req.body.background.trim().slice(0, 5000) : '';
    const skills = typeof req.body?.skills === 'string' ? req.body.skills.trim().slice(0, 600) : '';

    if (!name || !currentRole || background.length < 20) {
      res.status(400).json({
        error: 'INCOMPLETE_BRIEF',
        message: 'Completa tu nombre, rol principal y al menos unas líneas de tu trayectoria o proyectos.'
      });
      return;
    }

    const tone = parseTone(req.body?.tone);
    const lang = parseLang(req.body?.lang);
    const targetRole = typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 120) : '';
    const jobDescription = typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.trim().slice(0, 4000) : '';
    const seniority = typeof req.body?.seniority === 'string' ? req.body.seniority.trim().slice(0, 60) : 'Mid / Senior';
    const location = typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : '';
    const yearsExperience = Math.max(0, Math.min(45, Number(req.body?.yearsExperience) || 2));
    const education = typeof req.body?.education === 'string' ? req.body.education.trim().slice(0, 400) : '';
    const languages = typeof req.body?.languages === 'string' ? req.body.languages.trim().slice(0, 200) : '';
    const portfolioUrl = typeof req.body?.portfolioUrl === 'string' ? req.body.portfolioUrl.trim().slice(0, 200) : '';

    const payload = {
      name,
      currentRole,
      seniority,
      location,
      yearsExperience,
      skills,
      background,
      education,
      languages,
      portfolioUrl,
      targetRole,
      jobDescription,
      tone,
      lang
    };

    try {
      const profile = await createProfileFromScratchWithGemini(payload);
      const calibratedScreening =
        (await evaluateRecruiterDecisions({
          profile,
          targetRole: targetRole || currentRole,
          jobDescription
        })) || evaluateRecruiterDecisionsLocally({ profile, targetRole: targetRole || currentRole, jobDescription });

      res.json({
        sourceName: 'Perfil creado desde cero con IA',
        fallback: false,
        models: {
          analysis: ANALYSIS_MODEL,
          screening: calibratedScreening ? SCREENING_MODEL : null
        },
        profile,
        calibratedScreening
      });
    } catch (geminiErr: unknown) {
      console.warn('[create-profile] Gemini unavailable, using local fallback:', geminiErr instanceof Error ? geminiErr.message : String(geminiErr));
      const { profile, calibratedScreening } = createProfileFromScratchLocally(payload);
      res.json({
        sourceName: 'Perfil creado desde cero · Modo local',
        fallback: true,
        models: {
          analysis: 'local-fallback',
          screening: 'local-fallback'
        },
        profile,
        calibratedScreening
      });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'CREATE_PROFILE_FAILED', 'la creación del perfil con IA');
  }
});

app.post('/api/recruiter-audit', async (req: Request, res: Response) => {
  try {
    const profile = req.body?.profile as LinkedInProfileSimulation | undefined;
    if (!profile || !profile.name) {
      res.status(400).json({ error: 'INVALID_PROFILE', message: 'Perfil inválido.' });
      return;
    }
    const targetRole = typeof req.body?.targetRole === 'string' ? req.body.targetRole.slice(0, 120) : '';
    const jobDescription = typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 4000) : '';

    try {
      const calibratedScreening =
        (await evaluateRecruiterDecisions({ profile, targetRole, jobDescription })) ||
        evaluateRecruiterDecisionsLocally({ profile, targetRole, jobDescription });
      res.json({ calibratedScreening });
    } catch {
      const calibratedScreening = evaluateRecruiterDecisionsLocally({ profile, targetRole, jobDescription });
      res.json({ calibratedScreening, fallback: true });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'SCREENING_FAILED', 'el screening calibrado');
  }
});

app.post('/api/rewrite-section', async (req: Request, res: Response) => {
  try {
    const profile = req.body?.profile as LinkedInProfileSimulation | undefined;
    if (!profile || !profile.name) {
      res.status(400).json({ error: 'INVALID_PROFILE', message: 'Perfil inválido.' });
      return;
    }

    const opts = {
      profile,
      targetRole: typeof req.body?.targetRole === 'string' ? req.body.targetRole.slice(0, 120) : '',
      jobDescription: typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 4000) : '',
      customInstruction: typeof req.body?.customInstruction === 'string' ? req.body.customInstruction.slice(0, 400) : '',
      tone: parseTone(req.body?.tone),
      lang: parseLang(req.body?.lang)
    };

    try {
      const result = await rewriteProfileCopyWithGemini(opts);
      res.json({ model: ANALYSIS_MODEL, fallback: false, ...result });
    } catch {
      const result = rewriteProfileCopyLocally(opts);
      res.json({ model: 'local-fallback', fallback: true, ...result });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'REWRITE_FAILED', 'la reescritura con IA');
  }
});

app.post('/api/enhance-experience', async (req: Request, res: Response) => {
  try {
    const role = typeof req.body?.role === 'string' ? req.body.role.trim().slice(0, 120) : '';
    const company = typeof req.body?.company === 'string' ? req.body.company.trim().slice(0, 120) : '';
    const rawNotes = typeof req.body?.rawNotes === 'string' ? req.body.rawNotes.trim().slice(0, 3000) : '';

    if (!role || !company || rawNotes.length < 15) {
      res.status(400).json({
        error: 'INVALID_EXPERIENCE',
        message: 'Indica puesto, empresa y al menos una breve descripción de tus tareas o logros.'
      });
      return;
    }

    const opts = {
      role,
      company,
      dates: typeof req.body?.dates === 'string' ? req.body.dates.trim().slice(0, 80) : 'Actualidad',
      location: typeof req.body?.location === 'string' ? req.body.location.trim().slice(0, 100) : '',
      rawNotes,
      targetRole: typeof req.body?.targetRole === 'string' ? req.body.targetRole.trim().slice(0, 120) : '',
      tone: parseTone(req.body?.tone),
      lang: parseLang(req.body?.lang)
    };

    try {
      const experience = await enhanceExperienceWithGemini(opts);
      res.json({ model: ANALYSIS_MODEL, fallback: false, experience });
    } catch {
      const experience = enhanceExperienceLocally(opts);
      res.json({ model: 'local-fallback', fallback: true, experience });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'ENHANCE_EXP_FAILED', 'la mejora de experiencia con IA');
  }
});

app.post('/api/generate-post', async (req: Request, res: Response) => {
  try {
    const profile = req.body?.profile as LinkedInProfileSimulation | undefined;
    if (!profile || !profile.name) {
      res.status(400).json({ error: 'INVALID_PROFILE', message: 'Perfil inválido.' });
      return;
    }
    const opts = {
      profile,
      goal: typeof req.body?.goal === 'string' ? req.body.goal.slice(0, 300) : '',
      tone: parseTone(req.body?.tone),
      lang: parseLang(req.body?.lang)
    };
    try {
      const result = await generateLaunchPostAndInmailWithGemini(opts);
      res.json({ model: ANALYSIS_MODEL, fallback: false, ...result });
    } catch {
      const result = generateLaunchPostAndInmailLocally(opts);
      res.json({ model: 'local-fallback', fallback: true, ...result });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'POST_FAILED', 'la generación de publicación e InMail');
  }
});

app.post('/api/generate-banner', async (req: Request, res: Response) => {
  try {
    const role = typeof req.body?.role === 'string' ? req.body.role.slice(0, 100) : 'Professional';
    const track = typeof req.body?.track === 'string' ? req.body.track.slice(0, 60) : 'technology';
    const skills = Array.isArray(req.body?.skills) ? req.body.skills.slice(0, 6).map(String) : [];
    const styleHint = typeof req.body?.styleHint === 'string' ? req.body.styleHint.slice(0, 200) : undefined;

    try {
      const banner = await generateBannerWithGemini({ role, track, skills, styleHint });
      res.json({ model: BANNER_MODEL, fallback: false, ...banner });
    } catch {
      const banner = generateBannerLocally({ role, track, skills });
      res.json({ model: 'local-fallback', fallback: true, ...banner });
    }
  } catch (err: unknown) {
    handleGeminiError(res, err, 'BANNER_FAILED', 'la generación del banner IA');
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
