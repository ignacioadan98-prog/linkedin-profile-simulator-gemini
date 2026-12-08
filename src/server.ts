import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { extractTextFromDocx } from './docx.js';
import { analyzeCvLocally, extractPdfTextWithPdfJs } from './localAnalyzer.js';
import {
  ANALYSIS_MODEL,
  BANNER_MODEL,
  SCREENING_MODEL,
  analyzeCvWithGemini,
  evaluateRecruiterDecisions,
  generateBannerWithGemini,
  rewriteProfileCopyWithGemini
} from './gemini.js';
import type { CareerTone, LinkedInProfileSimulation, OutputLang } from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, '../public');

const app = express();
const PORT = Number(process.env.PORT || 3000);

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

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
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

      const sig = req.file.buffer.subarray(0, 4);
      const isLegacyDoc = ext === '.doc' || (sig.length === 4 && sig[0] === 0xd0 && sig[1] === 0xcf && sig[2] === 0x11 && sig[3] === 0xe0);

      if (isLegacyDoc) {
        res.status(400).json({
          error: 'LEGACY_DOC',
          message: 'Este archivo es Word antiguo (.doc). Guárdalo como PDF o Word moderno (.docx) para leerlo sin letras alteradas.'
        });
        return;
      } else if (ext === '.pdf' || rawMime === 'application/pdf') {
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
        let decoded: string;
        if (sig.length >= 2 && sig[0] === 0xff && sig[1] === 0xfe) {
          decoded = new TextDecoder('utf-16le').decode(req.file.buffer);
        } else if (sig.length >= 2 && sig[0] === 0xfe && sig[1] === 0xff) {
          decoded = new TextDecoder('utf-16be').decode(req.file.buffer);
        } else {
          try {
            decoded = new TextDecoder('utf-8', { fatal: true }).decode(req.file.buffer);
          } catch {
            decoded = new TextDecoder('windows-1252').decode(req.file.buffer);
          }
        }
        cvText =
          ext === '.rtf'
            ? decoded
                .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
                .replace(/\\u(-?\d+)\??/g, (_, n) => String.fromCharCode(Number(n) < 0 ? Number(n) + 65536 : Number(n)))
                .replace(/\\par[d]?|\\line/g, '\n')
                .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|pict|object)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '')
                .replace(/\\[a-z]+-?\d* ?/gi, '')
                .replace(/[{}]/g, '')
                .trim()
            : decoded;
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

      const calibratedScreening = await evaluateRecruiterDecisions({
        profile,
        targetRole,
        jobDescription
      });

      res.json({
        sourceName,
        models: {
          analysis: ANALYSIS_MODEL,
          screening: calibratedScreening ? SCREENING_MODEL : null
        },
        profile,
        calibratedScreening
      });
      return;
    } catch (geminiErr: unknown) {
      const rawBody = typeof (geminiErr as { body?: unknown })?.body === 'string' ? (geminiErr as { body: string }).body : '';
      const msg = geminiErr instanceof Error ? geminiErr.message : '';
      const isKeyIssue =
        msg === 'GEMINI_API_KEY_MISSING' ||
        rawBody.includes('API_KEY_INVALID') ||
        msg.includes('API key not valid');

      if (!isKeyIssue) {
        throw geminiErr;
      }

      // Seamless local PDF.js / text extraction fallback so uploading a CV ALWAYS works cleanly
      let fallbackText = cvText || '';
      if (!fallbackText && fileBuffer && mimeType === 'application/pdf') {
        fallbackText = await extractPdfTextWithPdfJs(fileBuffer);
      }
      if (!fallbackText || fallbackText.trim().length < 20) {
        res.status(400).json({
          error: 'SCANNED_PDF_NEEDS_GEMINI',
          message:
            'Este archivo parece ser una imagen o PDF escaneado. Configura una GEMINI_API_KEY válida para leerlo visualmente, o sube tu CV en Word (.docx) / pega el texto.'
        });
        return;
      }

      const localResult = analyzeCvLocally({
        cvText: fallbackText,
        targetRole,
        jobDescription,
        tone,
        lang
      });

      res.json({
        sourceName,
        fallbackMode: true,
        models: {
          analysis: 'Motor local PDF.js',
          screening: null
        },
        profile: localResult.profile,
        calibratedScreening: localResult.calibratedScreening
      });
      return;
    }
  } catch (err: unknown) {
    const rawBody = typeof (err as { body?: unknown })?.body === 'string' ? (err as { body: string }).body : '';
    const message = err instanceof Error ? err.message : 'Error inesperado al analizar el CV.';
    console.error('[analyze-cv error]', rawBody || err);
    res.status(500).json({
      error: 'ANALYSIS_FAILED',
      message: `No se pudo procesar el archivo: ${message}`
    });
  }
});

app.post('/api/recruiter-audit', async (req: Request, res: Response) => {
  try {
    const profile = req.body?.profile as LinkedInProfileSimulation | undefined;
    if (!profile || !profile.name) {
      res.status(400).json({ error: 'INVALID_PROFILE', message: 'Perfil inválido.' });
      return;
    }
    const calibratedScreening = await evaluateRecruiterDecisions({
      profile,
      targetRole: typeof req.body?.targetRole === 'string' ? req.body.targetRole.slice(0, 120) : '',
      jobDescription: typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 4000) : ''
    });
    res.json({ calibratedScreening });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error en screening calibrado.';
    res.status(500).json({ error: 'SCREENING_FAILED', message });
  }
});

app.post('/api/rewrite-section', async (req: Request, res: Response) => {
  try {
    const profile = req.body?.profile as LinkedInProfileSimulation | undefined;
    if (!profile || !profile.name) {
      res.status(400).json({ error: 'INVALID_PROFILE', message: 'Perfil inválido.' });
      return;
    }

    const result = await rewriteProfileCopyWithGemini({
      profile,
      targetRole: typeof req.body?.targetRole === 'string' ? req.body.targetRole.slice(0, 120) : '',
      jobDescription: typeof req.body?.jobDescription === 'string' ? req.body.jobDescription.slice(0, 4000) : '',
      tone: parseTone(req.body?.tone),
      lang: parseLang(req.body?.lang)
    });

    res.json({ model: ANALYSIS_MODEL, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al reescribir con Gemini.';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'GEMINI_API_KEY_MISSING',
        message: 'Configura GEMINI_API_KEY para reescribir secciones con Gemini.'
      });
      return;
    }
    console.error('[rewrite-section error]', err);
    res.status(500).json({ error: 'REWRITE_FAILED', message });
  }
});

app.post('/api/generate-banner', async (req: Request, res: Response) => {
  try {
    const role = typeof req.body?.role === 'string' ? req.body.role.slice(0, 100) : 'Professional';
    const track = typeof req.body?.track === 'string' ? req.body.track.slice(0, 60) : 'technology';
    const skills = Array.isArray(req.body?.skills) ? req.body.skills.slice(0, 6).map(String) : [];
    const styleHint = typeof req.body?.styleHint === 'string' ? req.body.styleHint.slice(0, 200) : undefined;

    const banner = await generateBannerWithGemini({ role, track, skills, styleHint });
    res.json({ model: BANNER_MODEL, ...banner });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al generar banner.';
    if (message === 'GEMINI_API_KEY_MISSING') {
      res.status(503).json({
        error: 'GEMINI_API_KEY_MISSING',
        message: 'Configura GEMINI_API_KEY para generar banners con Nano Banana 2.1.'
      });
      return;
    }
    console.error('[generate-banner error]', err);
    res.status(500).json({ error: 'BANNER_FAILED', message });
  }
});

app.listen(PORT, () => {
  console.log(`LinkedIn Simulator + Gemini API escuchando en http://localhost:${PORT}`);
  console.log(`GEMINI_API_KEY configurada: ${Boolean(process.env.GEMINI_API_KEY)}`);
});
