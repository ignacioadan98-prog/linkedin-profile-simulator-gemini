# Simulador de Perfil de LinkedIn 2026 + Gemini API

Aplicación full-stack (Node.js + TypeScript + Express + `@google/genai` v3.7+) que analiza cualquier CV (**PDF nativo o escaneado, DOCX, imagen PNG/JPG, TXT o Markdown**) y simula un perfil de LinkedIn alineado a las tendencias actuales de búsqueda de reclutadores.

## Capacidades e integración con Gemini API

- **`gemini-4-hydrogen` (Interactions API + Structured Output):**
  - Lectura multimodal nativa de PDFs e imágenes de CV (`type: "document"` / `type: "image"`) con `store: false` para privacidad.
  - 3 variantes de titular SEO (≤220 caracteres, optimizados para el corte móvil de 70 caracteres).
  - Consulta **Booleana real** de LinkedIn Recruiter con verificación `✓ Match` / `× Falta` por término.
  - **Filtro Anti-Clichés de IA** que detecta frases genéricas y propone reemplazos concretos.
  - **Estandarización de títulos de puesto**, reescritura de logros (fórmula XYZ), detección de métricas faltantes y aptitudes vinculadas por puesto (*Skills-First*).
  - **Match contra Vacante (Job Description)** y nota corta (≤300 caracteres) para contactar reclutadores.
- **`gemini-decision-1` (Decisions API, `v1beta`):**
  - Screening calibrado con probabilidades reales (`P(pasa filtro 6s)`, `Autenticidad Anti-cliché IA`, `Títulos buscables`, `Impacto cuantificado`, `Alineación Skills-First 2026`).
- **`gemini-nano-banana-2.1`:**
  - Generación de banners profesionales `16:9` personalizados para la portada de LinkedIn.
- **Respaldo local con `unpdf` (PDF.js) y decodificación segura:**
  - Si `GEMINI_API_KEY` no está configurada o no es válida, el backend extrae texto limpio de PDFs con `unpdf` (PDF.js), Word (`.docx`) y texto (`UTF-8`, `UTF-16`, `Windows-1252`, `RTF`), evitando caracteres ilegibles y detectando archivos Word antiguos (`.doc`).

## Cómo ejecutar

```bash
cp .env.example .env
# Agrega tu GEMINI_API_KEY en .env (https://aistudio.google.com/apikey)

npm install
npm run build
npm start
```

Abre `http://localhost:3000` en tu navegador.

## Endpoints

- `GET /api/health` — estado del servidor y modelos configurados.
- `GET /api/samples` — lista de CVs de ejemplo.
- `POST /api/analyze-cv` — analiza un CV (`multipart/form-data` o JSON) con `targetRole`, `jobDescription`, `tone` y `lang`, devolviendo el perfil estructurado y el screening calibrado.
- `POST /api/recruiter-audit` — ejecuta el screening calibrado con `gemini-decision-1`.
- `POST /api/rewrite-section` — reescribe titular, *Acerca de*, roles objetivo y nota InMail con Gemini.
- `POST /api/generate-banner` — genera una portada `16:9` con `gemini-nano-banana-2.1`.
