const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getInitials(name) {
  const parts = String(name || 'US').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'US';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

let lastAnnounce = '';
function announce(msg) {
  const el = $('sr-announcer');
  if (!el) return;
  let text = msg;
  if (text === lastAnnounce) text += '\u00A0';
  lastAnnounce = text;
  el.textContent = '';
  requestAnimationFrame(() => { el.textContent = text; });
}

function notifyScreenReader(message) {
  if (typeof document.ariaNotify === 'function') {
    document.ariaNotify(message);
  } else {
    announce(message);
  }
}

function sanitizeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$)/.test(trimmed) ? `https://${trimmed}` : '');
  if (!candidate) return '';
  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function createSafeImage({ src, alt = '', width, height }) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.referrerPolicy = 'no-referrer';
  if (width) img.width = width;
  if (height) img.height = height;
  return img;
}

async function fetchJson(url, options = {}, timeoutMs = 60_000) {
  const init = { ...options };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' && !init.signal) {
    init.signal = AbortSignal.timeout(timeoutMs);
  }
  try {
    const res = await fetch(url, init);
    const data = await res.json().catch(() => ({}));
    return { res, data };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new Error('La solicitud tardó demasiado en responder. Inténtalo de nuevo.', { cause: err });
    }
    throw err;
  }
}

const supportsPopover = Object.hasOwn(HTMLElement.prototype, 'popover');
const pendingToasts = [];
let modalCloseBound = null;

function mountToast(message, kind = 'info') {
  const region = $('toast-region');
  if (!region) return;
  const triggerEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  const item = document.createElement('div');
  item.className = `toast-item ${kind === 'error' ? 'is-error' : kind === 'success' ? 'is-success' : ''}`.trim();

  const textEl = document.createElement('span');
  textEl.className = 'toast-msg';
  textEl.textContent = message;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'toast-close';
  closeBtn.setAttribute('aria-label', 'Cerrar notificación');
  closeBtn.textContent = '×';

  item.append(textEl, closeBtn);
  region.append(item);

  if (supportsPopover && !region.matches(':popover-open')) {
    try { region.showPopover(); } catch { /* ignore if detached */ }
  }

  let timerId = null;
  let paused = false;

  const dismiss = (manual = false) => {
    clearTimeout(timerId);
    const wasFocused = item.contains(document.activeElement);
    const nextToast = item.nextElementSibling || item.previousElementSibling;
    item.remove();
    if (!region.children.length && supportsPopover && region.matches(':popover-open')) {
      try { region.hidePopover(); } catch { /* ignore */ }
    }
    if (manual && wasFocused) {
      const nextClose = nextToast?.querySelector('.toast-close');
      if (nextClose instanceof HTMLElement) nextClose.focus();
      else if (triggerEl?.isConnected) triggerEl.focus();
    }
  };

  const scheduleDismiss = () => {
    clearTimeout(timerId);
    if (paused) return;
    timerId = setTimeout(() => {
      if (!item.contains(document.activeElement)) dismiss(false);
    }, 5000);
  };

  closeBtn.addEventListener('click', () => dismiss(true));
  item.addEventListener('mouseenter', () => { paused = true; clearTimeout(timerId); });
  item.addEventListener('mouseleave', () => { paused = false; scheduleDismiss(); });
  item.addEventListener('focusin', () => { paused = true; clearTimeout(timerId); });
  item.addEventListener('focusout', () => { paused = false; scheduleDismiss(); });

  scheduleDismiss();
}

function showToast(message, kind = 'info') {
  notifyScreenReader(message);
  const openModal = document.querySelector('dialog:modal');
  if (openModal) {
    pendingToasts.push({ message, kind });
    if (modalCloseBound !== openModal) {
      modalCloseBound = openModal;
      openModal.addEventListener('close', () => {
        modalCloseBound = null;
        while (pendingToasts.length) {
          const next = pendingToasts.shift();
          mountToast(next.message, next.kind);
        }
      }, { once: true });
    }
    return;
  }
  mountToast(message, kind);
}

/* Dialog closedby="any" fallback */
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e, dialog) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let downOutside = false;
    dialog.addEventListener('pointerdown', (e) => { downOutside = outside(e, dialog); });
    dialog.addEventListener('pointerup', (e) => { if (downOutside && outside(e, dialog)) dialog.close(''); });
  }
}

/* Accessible Copy Button */
const copyTimers = new WeakMap();
let lastCopyMsg = '';

function legacyCopy(text) {
  const prevFocus = document.activeElement;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    prevFocus?.focus?.({ preventScroll: true });
  }
}

function reportCopy(button, ok) {
  const tip = button.nextElementSibling;
  clearTimeout(copyTimers.get(button));
  button.removeAttribute('data-copied');
  button.removeAttribute('data-failed');
  let msg = ok ? 'Copiado' : 'No se pudo copiar';
  if (msg === lastCopyMsg) msg += '\u00A0';
  lastCopyMsg = msg;
  if (tip) tip.textContent = '';
  void button.offsetWidth;
  button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
  requestAnimationFrame(() => { if (tip) tip.textContent = msg; });
  copyTimers.set(button, setTimeout(() => {
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    if (tip) tip.textContent = '';
  }, 2000));
}

async function copyFromTarget(button, target) {
  const text = target.matches('input, textarea')
    ? target.value
    : (target.textContent || target.innerText || '').trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    reportCopy(button, true);
  } catch {
    reportCopy(button, legacyCopy(text));
  }
}

if ('CommandEvent' in window) {
  document.addEventListener('command', (e) => {
    if (e.command === '--copy') copyFromTarget(e.source, e.target);
  }, true);
} else {
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented) return;
    const btn = e.target.closest('button[command="--copy"]');
    if (!btn) return;
    const target = document.getElementById(btn.getAttribute('commandfor'));
    if (target) copyFromTarget(btn, target);
  });
}

/* Application State */
const state = {
  profile: null,
  calibratedScreening: null,
  jobDescription: '',
  sourceName: '',
  model: 'gemini-4-hydrogen',
  mode: 'optimized',
  workspaceView: 'editor', // 'editor' | 'recruiter'
  headlineKey: 'seoImpact',
  customHeadline: null,
  customAbout: null,
  aboutExpanded: false,
  openToWork: false,
  avatarDataUrl: '',
  aiBannerDataUrl: '',
  svgBannerIdx: 0,
  tone: 'modern',
  lang: 'es',
  recruiter: {
    booleanQuery: '',
    layout: 'split', // 'split' | 'list'
    activeTab: 'profile', // 'profile' | 'screening' | 'activity'
    pipelineStage: 'Sin revisar',
    titleScope: 'any', // 'any' | 'current'
    selectedTitles: new Set(),
    selectedLocations: new Set(),
    selectedSkills: new Set(),
    selectedLangs: new Set(),
    minYears: 0,
    spotOtw: false,
    spotMetrics: true,
    spotAuthentic: false,
    notes: [],
    inmailSubject: '',
    inmailBody: ''
  }
};

function getActiveHeadline() {
  const p = state.profile;
  if (!p) return '';
  if (state.mode === 'original') return p.originalHeadline || p.primaryRole;
  if (state.customHeadline) return state.customHeadline;
  return p.headlineVariants?.[state.headlineKey] || p.headlineVariants?.seoImpact || p.primaryRole;
}

function getActiveAbout() {
  const p = state.profile;
  if (!p) return '';
  if (state.mode === 'original') {
    return p.originalSummary || 'No se incluyó un resumen original. Activa "Optimizado IA" para ver la versión generada.';
  }
  return state.customAbout ?? p.optimizedAbout;
}

function getSearchableCorpus() {
  const p = state.profile;
  if (!p) return '';
  return [
    p.name,
    p.location,
    p.primaryRole,
    getActiveHeadline(),
    getActiveAbout(),
    ...(p.openToRoles || []),
    ...(p.top5Skills || []),
    ...(p.allSkills || []),
    ...(p.experience || []).flatMap((e) => [
      e.role,
      e.standardizedRole,
      e.company,
      e.location,
      ...(e.linkedSkills || []),
      ...(e.bullets || []).map((b) => b.optimized)
    ]),
    ...(p.education || []).map((ed) => `${ed.degree} ${ed.institution}`),
    ...(p.certifications || []),
    ...(p.languages || []).map((l) => `${l.name} ${l.level}`)
  ]
    .filter(Boolean)
    .join(' \n ')
    .toLowerCase();
}

function parseBooleanTerms(query) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const terms = [];
  const seen = new Set();
  const pushTerm = (t) => {
    const clean = t.trim().replace(/^["'()]+|["'()]+$/g, '').trim();
    if (!clean || clean.length < 2) return;
    if (/^(AND|OR|NOT)$/i.test(clean)) return;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      terms.push(clean);
    }
  };
  const quoted = [...raw.matchAll(/"([^"]+)"/g)];
  for (const m of quoted) pushTerm(m[1]);
  const remainder = raw.replace(/"[^"]+"/g, ' ');
  for (const part of remainder.split(/[\s(),]+/)) {
    pushTerm(part);
  }
  return terms.slice(0, 14);
}

function highlightRecruiterText(text, terms, counterObj) {
  const safe = escapeHtml(text || '');
  const validTerms = [...new Set((terms || []).filter((t) => t && t.trim().length >= 2))]
    .sort((a, b) => b.length - a.length);
  if (!validTerms.length) return safe;
  const pattern = new RegExp(`(${validTerms.map((t) => escapeRegExp(escapeHtml(t))).join('|')})`, 'gi');
  return safe.replace(pattern, (match) => {
    if (counterObj) counterObj.count += 1;
    return `<mark class="rec-hl">${match}</mark>`;
  });
}

function initRecruiterStateFromProfile(p) {
  const r = state.recruiter;
  r.booleanQuery = p.recruiterIntelligence?.booleanSearchQuery || `"${p.primaryRole}"`;
  r.pipelineStage = 'Sin revisar';
  r.titleScope = 'any';
  r.selectedTitles = new Set([p.primaryRole].filter(Boolean));
  r.selectedLocations = new Set(p.location ? [p.location] : []);
  const seedSkills = (p.top5Skills?.length ? p.top5Skills : p.allSkills || []).slice(0, 3);
  r.selectedSkills = new Set(seedSkills);
  r.selectedLangs = new Set((p.languages || []).slice(0, 1).map((l) => l.name));
  r.minYears = Math.max(0, Math.min(10, Math.floor((p.yearsExperience || 1) - 1)));
  r.spotOtw = state.openToWork;
  r.spotMetrics = true;
  r.spotAuthentic = false;
  r.notes = [];
  r.inmailSubject = `Oportunidad para ${p.primaryRole} — nos llamó la atención tu experiencia`;
  r.inmailBody =
    p.recruiterIntelligence?.recruiterOutreachNote ||
    `Hola ${p.name?.split(' ')[0] || ''}, vi tu perfil como ${p.primaryRole} y tu experiencia en ${(p.top5Skills || []).slice(0, 3).join(', ')}. Me encantaría compartirte un rol alineado a tu trayectoria.`;
}

function setWorkspaceView(view) {
  state.workspaceView = view === 'recruiter' ? 'recruiter' : 'editor';
  const isRec = state.workspaceView === 'recruiter';
  document.body.classList.toggle('recruiter-mode', isRec);
  $('btn-toggle-recruiter').setAttribute('aria-checked', String(isRec));
  $('brand-wordmark').textContent = isRec ? 'LinkedIn Recruiter' : 'Simulador LinkedIn 2026';
  $('editor-only-controls').hidden = isRec;
  $('editor-workspace').hidden = isRec;
  $('recruiter-workspace').hidden = !isRec;

  if (isRec && state.profile) {
    renderRecruiterView();
    announce('Vista LinkedIn Recruiter activada. Mostrando búsqueda, filtros aplicados y previsualización de reclutador.');
  } else if (state.profile) {
    renderProfile();
    announce('Vista de edición de perfil activada.');
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderSvgBanner(p) {
  const palettes = [
    ['#0A66C2', '#004182', '#378FE9'],
    ['#0F172A', '#1E3A5F', '#38BDF8'],
    ['#1B4965', '#2C6E49', '#5FA8D3'],
    ['#1B365D', '#2D4F6C', '#4A6FA5']
  ];
  const [c1, c2, c3] = palettes[state.svgBannerIdx % palettes.length];
  const role = escapeHtml((p.primaryRole || '').slice(0, 44));
  const tags = (p.top5Skills || p.allSkills || []).slice(0, 4).map(escapeHtml).join('  •  ');
  return `<svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Banner profesional SVG">
    <defs>
      <linearGradient id="bnGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c2}"/>
        <stop offset="65%" stop-color="${c1}"/>
        <stop offset="100%" stop-color="${c3}"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="300" fill="url(#bnGrad)"/>
    <circle cx="1050" cy="40" r="165" fill="#ffffff" fill-opacity="0.06"/>
    <circle cx="940" cy="285" r="135" fill="#ffffff" fill-opacity="0.05"/>
    <text x="1140" y="138" text-anchor="end" fill="#ffffff" font-family="Plus Jakarta Sans, system-ui, sans-serif" font-size="30" font-weight="700">${role}</text>
    <text x="1140" y="180" text-anchor="end" fill="#ffffff" fill-opacity="0.86" font-family="Public Sans, system-ui, sans-serif" font-size="16">${tags}</text>
  </svg>`;
}

function renderProfile() {
  const p = state.profile;
  if (!p) return;
  const isOpt = state.mode === 'optimized';

  $('btn-mode-optimized').setAttribute('aria-pressed', String(isOpt));
  $('btn-mode-original').setAttribute('aria-pressed', String(!isOpt));
  $('source-title').textContent = `Perfil simulado desde: ${state.sourceName}`;
  $('source-sub').textContent = isOpt
    ? `Optimizado con IA · Área: ${p.detectedTrack} · ${(p.experience || []).length} puestos analizados`
    : 'Vista comparativa del contenido original';

  // Banner
  if (state.aiBannerDataUrl) {
    $('banner-visual').replaceChildren(
      createSafeImage({
        src: state.aiBannerDataUrl,
        alt: 'Banner profesional generado con IA',
        width: 1200,
        height: 300
      })
    );
  } else {
    $('banner-visual').innerHTML = renderSvgBanner(p);
  }

  // Avatar & OTW
  const initials = getInitials(p.name);
  $('avatar-initials').textContent = initials;
  if (state.avatarDataUrl) {
    $('avatar-img').src = state.avatarDataUrl;
    $('avatar-img').hidden = false;
    $('avatar-initials').hidden = true;
  } else {
    $('avatar-img').hidden = true;
    $('avatar-initials').hidden = false;
  }
  $('avatar-circle').classList.toggle('has-otw', state.openToWork);
  $('otw-tag').hidden = !state.openToWork;
  $('btn-toggle-otw').setAttribute('aria-pressed', String(state.openToWork));

  // Header fields
  $('profile-name').textContent = p.name;
  const hl = getActiveHeadline();
  $('profile-headline').textContent = hl;
  $('headline-char-meter').textContent = `${hl.length}/220`;
  $('variant-bar').hidden = !isOpt;

  document.querySelectorAll('.variant-btn').forEach((btn) => {
    const active = !state.customHeadline && btn.dataset.variant === state.headlineKey;
    btn.setAttribute('aria-pressed', String(active));
  });

  $('profile-location').textContent = p.location || 'Ubicación por confirmar';
  $('profile-slug').textContent = p.customSlug || '';
  $('profile-years').textContent = `+${p.yearsExperience || 1} años de trayectoria`;

  const safePortfolioUrl = sanitizeHttpUrl(p.portfolioUrl);
  if (safePortfolioUrl) {
    $('portfolio-wrap').hidden = false;
    $('portfolio-link').href = safePortfolioUrl;
    $('portfolio-link').textContent = safePortfolioUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32);
    $('hero-cta-third').textContent = 'Ver portafolio';
  } else {
    $('portfolio-wrap').hidden = true;
    $('portfolio-link').removeAttribute('href');
    $('hero-cta-third').textContent = 'Servicios';
  }

  if (p.experience?.[0]?.company) {
    $('hero-company-chip').hidden = false;
    $('hero-company-badge').textContent = getInitials(p.experience[0].company);
    $('hero-company-name').textContent = p.experience[0].company;
  } else {
    $('hero-company-chip').hidden = true;
  }
  if (p.education?.[0]) {
    $('hero-edu-chip').hidden = false;
    const label = p.education[0].institution || p.education[0].degree;
    $('hero-edu-badge').textContent = getInitials(label);
    $('hero-edu-name').textContent = label;
  } else {
    $('hero-edu-chip').hidden = true;
  }

  $('open-roles-list').textContent = (p.openToRoles || [p.primaryRole]).join(' · ');

  // 2026 Recruiter Intelligence Card (unboxed zero-pill metadata)
  const intel = p.recruiterIntelligence || {};
  $('bool-query').textContent = intel.booleanSearchQuery || '';
  $('bool-tokens').innerHTML = (intel.booleanTokens || []).map((t) => `
    <span class="${t.matched ? 'token-ok' : 'token-miss'}" title="${escapeHtml(t.foundIn)}">
      ${t.matched ? '✓' : '×'} ${escapeHtml(t.term)} <span style="color:var(--muted);font-weight:400;">(${escapeHtml(t.foundIn)})</span>
    </span>
  `).join('');

  $('cliche-list').innerHTML = (intel.aiClicheAlerts || []).length
    ? intel.aiClicheAlerts.map((c) => `
        <div class="cliche-row">
          <span style="color:var(--warning);font-weight:700;">Evitar: "${escapeHtml(c.phrase)}"</span>
          <span style="color:var(--muted);">${escapeHtml(c.reason)}</span>
          <span style="color:var(--success);font-weight:600;">→ ${escapeHtml(c.replacement)}</span>
        </div>
      `).join('')
    : `<p style="color:var(--success);font-weight:600;">✓ Sin clichés genéricos detectados.</p>`;

  $('outreach-note').textContent = intel.recruiterOutreachNote || '';
  $('title-std-note').textContent = intel.titleStandardizationNote ? `Títulos estándar: ${intel.titleStandardizationNote}` : '';
  $('job-match-text').textContent = intel.jobMatchSummary || '';

  // Featured
  $('featured-grid').innerHTML = (p.featuredSuggestions || []).map((f) => `
    <div class="featured-card">
      <div>
        <span class="featured-type">${escapeHtml(f.type)}</span>
        <p class="featured-title">${escapeHtml(f.title)}</p>
        <p class="featured-desc">${escapeHtml(f.description)}</p>
      </div>
      <span class="link-text" style="font-size:0.75rem;">Evidencia recomendada</span>
    </div>
  `).join('');

  // About with "...ver más" fold
  const aboutFull = getActiveAbout();
  $('about-full').textContent = aboutFull;
  const needsFold = aboutFull.length > 260;
  if (needsFold && !state.aboutExpanded) {
    $('about-preview').textContent = aboutFull.slice(0, 252).trimEnd() + '…';
    $('about-preview').hidden = false;
    $('about-full').hidden = true;
    $('btn-toggle-about').hidden = false;
    $('btn-toggle-about').setAttribute('aria-expanded', 'false');
    $('btn-toggle-about').textContent = '…ver más (simular corte de LinkedIn)';
  } else {
    $('about-preview').hidden = true;
    $('about-full').hidden = false;
    $('btn-toggle-about').hidden = !needsFold;
    $('btn-toggle-about').setAttribute('aria-expanded', 'true');
    $('btn-toggle-about').textContent = 'Ver menos';
  }

  const top5 = (p.top5Skills?.length ? p.top5Skills : p.allSkills || []).slice(0, 5);
  $('top5-skills').textContent = top5.join(' · ');

  // Experience
  $('exp-list').innerHTML = (p.experience || []).map((exp, idx) => {
    const copyId = `exp-copy-${idx}`;
    const displayRole = isOpt && exp.standardizedRole ? exp.standardizedRole : exp.role;
    const roleChanged = isOpt && exp.standardizedRole && exp.standardizedRole.toLowerCase() !== (exp.role || '').toLowerCase();
    const plain = `${displayRole} — ${exp.company}\n${exp.dates}${exp.location ? ' · ' + exp.location : ''}\n` +
      (exp.bullets || []).map((b) => `• ${isOpt ? b.optimized : b.original}`).join('\n');
    return `
      <li class="exp-item">
        <div class="exp-top">
          <div class="exp-meta">
            <span class="org-badge" style="width:40px;height:40px;font-size:0.8rem;">${escapeHtml(getInitials(exp.company || exp.role))}</span>
            <div>
              <h3 class="exp-role">${escapeHtml(displayRole)} ${roleChanged ? `<span class="exp-role-note">· Título estándar (original: ${escapeHtml(exp.role)})</span>` : ''}</h3>
              <p class="exp-company">${escapeHtml(exp.company)}</p>
              <p class="exp-dates">${escapeHtml(exp.dates)}${exp.location ? ' · ' + escapeHtml(exp.location) : ''}</p>
            </div>
          </div>
          <div style="display:flex;gap:0.35rem;align-items:center;">
            <button type="button" class="btn btn-secondary btn-sm" data-enhance-exp="${idx}">Mejorar IA</button>
            <span class="copy-wrap">
              <button type="button" class="btn btn-secondary btn-icon copy-btn" command="--copy" commandfor="${copyId}" aria-label="Copiar experiencia ${escapeHtml(exp.role)}">
                <svg class="icon-copy" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                <svg class="icon-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
              </button>
              <span class="copy-tip" role="status"></span>
            </span>
          </div>
        </div>
        <div id="${copyId}" class="visually-hidden">${escapeHtml(plain)}</div>
        <ul class="bullet-list">
          ${(exp.bullets || []).map((b) => `
            <li class="bullet-row">
              <span class="bullet-dot" aria-hidden="true">•</span>
              <div>
                <span>${escapeHtml(isOpt ? b.optimized : b.original)}</span>
                ${isOpt && b.hasMetric ? '<span class="bullet-tag-ok">· Métrica verificable</span>' : ''}
                ${isOpt && !b.hasMetric && b.metricSuggestion ? `<span class="metric-hint">Sugerencia de métrica: ${escapeHtml(b.metricSuggestion)}</span>` : ''}
              </div>
            </li>
          `).join('')}
        </ul>
        ${exp.linkedSkills?.length ? `<p class="linked-skills"><strong>Aptitudes vinculadas:</strong> ${exp.linkedSkills.map(escapeHtml).join(' · ')}</p>` : ''}
      </li>
    `;
  }).join('');

  // Skills
  $('skills-copy-src').textContent = (p.allSkills || []).join('\n');
  $('skills-wrap').innerHTML = (p.allSkills || []).map((sk, idx) => `
    <span class="skill-chip ${idx < 5 ? 'tint-brand' : ''}">
      ${idx < 5 ? '<span aria-hidden="true">★</span>' : ''}
      ${escapeHtml(sk)}
      <button type="button" data-rm-skill="${idx}" aria-label="Quitar aptitud ${escapeHtml(sk)}">×</button>
    </span>
  `).join('');

  const missing = (p.missingKeywords2026 || []).filter((k) => !(p.allSkills || []).includes(k));
  $('missing-kw-box').hidden = missing.length === 0;
  $('missing-kw-list').innerHTML = missing.map((kw) => `
    <button type="button" class="kw-add-btn" data-add-kw="${escapeHtml(kw)}">+ ${escapeHtml(kw)}</button>
  `).join('');

  // Education & Certifications
  $('edu-list').innerHTML = (p.education || []).length
    ? p.education.map((ed) => `
        <li>
          <strong>${escapeHtml(ed.degree)}</strong>
          ${ed.institution ? `<p style="color:var(--muted);">${escapeHtml(ed.institution)}</p>` : ''}
          ${ed.dates ? `<p style="color:var(--muted);">${escapeHtml(ed.dates)}</p>` : ''}
        </li>
      `).join('')
    : `<li style="color:var(--muted);">No se detectó educación en el perfil.</li>`;

  $('certs-wrap').hidden = !(p.certifications?.length);
  $('certs-list').innerHTML = (p.certifications || []).map((c) => `<li>• ${escapeHtml(c)}</li>`).join('');

  // Languages
  $('lang-list').innerHTML = (p.languages || []).map((l) => `
    <li style="display:flex;justify-content:space-between;gap:0.5rem;padding-bottom:0.45rem;border-bottom:1px solid var(--border);">
      <strong>${escapeHtml(l.name)}</strong>
      <span style="color:var(--muted);text-align:right;">${escapeHtml(l.level)}</span>
    </li>
  `).join('');

  // Audit Score Sidebar
  const audit = p.audit || { totalScore: 0, tier: 'En revisión', summary: '', breakdown: [], actions: [] };
  const score = Math.max(0, Math.min(100, Math.round(audit.totalScore || 0)));
  $('score-num').textContent = String(score);
  $('score-svg').setAttribute('aria-label', `Puntuación de perfil: ${score} de 100`);
  const ring = $('score-ring');
  ring.style.strokeDashoffset = String(213.6 - (213.6 * score) / 100);
  const scoreColor = score >= 82 ? 'var(--success)' : (score >= 60 ? 'var(--warning)' : 'var(--error)');
  ring.style.stroke = scoreColor;
  $('score-tier').textContent = audit.tier || 'Evaluado';
  $('score-tier').style.color = scoreColor;
  $('score-summary').textContent = audit.summary || '';

  $('score-breakdown').innerHTML = (audit.breakdown || []).map((b) => {
    const pct = Math.min(100, Math.round((b.score / Math.max(1, b.max)) * 100));
    const col = pct >= 80 ? 'var(--success)' : (pct >= 50 ? 'var(--warning)' : 'var(--error)');
    return `
      <li>
        <div style="display:flex;justify-content:space-between;gap:0.5rem;">
          <span>${escapeHtml(b.label)}</span>
          <span style="color:var(--muted);font-variant-numeric:tabular-nums;">${b.score}/${b.max}</span>
        </div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col};"></div></div>
      </li>
    `;
  }).join('');

  // Calibrated Screening
  const sc = state.calibratedScreening;
  if (sc && sc.signals?.length) {
    $('screening-card').hidden = false;
    $('screen-overall').textContent = `${sc.overallReadiness}% listo`;
    $('screen-overall').style.color = sc.overallReadiness >= 80 ? 'var(--success)' : (sc.overallReadiness >= 60 ? 'var(--warning)' : 'var(--error)');
    $('screening-signals').innerHTML = sc.signals.map((sig) => {
      const col = sig.value >= 75 ? 'var(--success)' : (sig.value >= 50 ? 'var(--warning)' : 'var(--error)');
      return `
        <li class="signal-item">
          <div style="display:flex;justify-content:space-between;gap:0.4rem;align-items:baseline;">
            <strong>${escapeHtml(sig.label)}</strong>
            <span style="font-weight:700;color:${col};font-variant-numeric:tabular-nums;">${sig.value}%</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${sig.value}%;background:${col};"></div></div>
          <div style="display:flex;justify-content:space-between;margin-top:0.25rem;color:var(--muted);font-size:0.72rem;">
            <span>${escapeHtml(sig.verdict)}</span>
            <span>Confianza: ${sig.confidence}%</span>
          </div>
        </li>
      `;
    }).join('');
  } else {
    $('screening-card').hidden = true;
  }

  // Mini Recruiter Preview in sidebar
  if (state.avatarDataUrl) {
    $('rec-avatar').replaceChildren(
      createSafeImage({ src: state.avatarDataUrl, alt: '', width: 44, height: 44 })
    );
  } else {
    $('rec-avatar').textContent = initials;
  }
  $('rec-name').textContent = p.name;
  $('rec-headline').textContent = hl.length > 78 ? hl.slice(0, 76).trimEnd() + '…' : hl;
  $('rec-location').textContent = p.location || '';
  $('rec-current').textContent = p.experience?.[0]
    ? `${p.experience[0].standardizedRole || p.experience[0].role}${p.experience[0].company ? ' en ' + p.experience[0].company : ''}`
    : p.primaryRole;
  $('rec-tags').textContent = top5.slice(0, 4).join(' · ');

  // Checklist
  $('action-list').innerHTML = (audit.actions || []).map((a) => `
    <li class="check-item">
      <span style="color:${a.status === 'ok' ? 'var(--success)' : 'var(--warning)'};font-weight:700;" aria-hidden="true">${a.status === 'ok' ? '✓' : '!'}</span>
      <div style="min-width:0;flex:1;">
        <p style="font-weight:700;">${escapeHtml(a.title)}</p>
        <p style="color:var(--muted);margin-top:0.12rem;">${escapeHtml(a.detail)}</p>
        ${a.status !== 'ok' && a.actionId ? `<button type="button" class="text-link-btn" data-jump="${escapeHtml(a.actionId)}">Aplicar ahora →</button>` : ''}
      </div>
    </li>
  `).join('');

  // Sync sidebar re-opt form
  $('reopt-role').value = p.primaryRole || '';
  $('reopt-jd').value = state.jobDescription || '';
  $('reopt-tone').value = state.tone;
  $('reopt-lang').value = state.lang;
}

/* =========================================================
   EXACT LINKEDIN RECRUITER PERSPECTIVE RENDERER
   ========================================================= */
function evaluateRecruiterFilters() {
  const p = state.profile;
  const r = state.recruiter;
  const corpus = getSearchableCorpus();
  const hlLower = getActiveHeadline().toLowerCase();
  const expList = p.experience || [];
  const currentTitles = expList[0] ? `${expList[0].role} ${expList[0].standardizedRole}`.toLowerCase() : hlLower;
  const allTitles = [p.primaryRole, ...(p.openToRoles || []), hlLower, ...expList.flatMap((e) => [e.role, e.standardizedRole])]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const allSkillsLower = new Set((p.allSkills || []).map((s) => s.toLowerCase()));
  const allLangsLower = (p.languages || []).map((l) => l.name.toLowerCase());

  const checks = [];
  const failures = [];
  const missingSkillFixes = [];

  // 1. Title filter
  if (r.selectedTitles.size > 0) {
    const scopeHaystack = r.titleScope === 'current' ? `${currentTitles} ${hlLower}` : allTitles;
    const matchedAnyTitle = [...r.selectedTitles].some((t) => scopeHaystack.includes(t.toLowerCase()));
    checks.push({ label: 'Título de puesto', pass: matchedAnyTitle });
    if (!matchedAnyTitle) {
      failures.push(`Título (${r.titleScope === 'current' ? 'solo actual' : 'actual/anterior'})`);
    }
  }

  // 2. Location filter
  if (r.selectedLocations.size > 0) {
    const locHaystack = `${p.location || ''} ${expList.map((e) => e.location).join(' ')}`.toLowerCase();
    const matchedLoc = [...r.selectedLocations].some((loc) => {
      if (loc === 'Remoto') return /remoto|remote|híbrido|hybrid/i.test(locHaystack);
      return locHaystack.includes(loc.toLowerCase());
    });
    checks.push({ label: 'Ubicación', pass: matchedLoc });
    if (!matchedLoc) failures.push('Ubicación / Remoto');
  }

  // 3. Skills filter (AND logic like LinkedIn Recruiter required skills)
  for (const sk of r.selectedSkills) {
    const hasSkill = allSkillsLower.has(sk.toLowerCase()) || corpus.includes(sk.toLowerCase());
    checks.push({ label: `Aptitud: ${sk}`, pass: hasSkill });
    if (!hasSkill) {
      failures.push(`Aptitud "${sk}"`);
      missingSkillFixes.push(sk);
    }
  }

  // 4. Min years experience
  if (r.minYears > 0) {
    const yrsOk = (p.yearsExperience || 0) >= r.minYears;
    checks.push({ label: `Experiencia ≥ ${r.minYears} años`, pass: yrsOk });
    if (!yrsOk) failures.push(`Mín. ${r.minYears} años (perfil: ${p.yearsExperience || 0})`);
  }

  // 5. Spotlights
  if (r.spotOtw) {
    checks.push({ label: 'Spotlight: Abierto a oportunidades', pass: state.openToWork });
    if (!state.openToWork) failures.push('Marco #OpenToWork inactivo');
  }
  if (r.spotMetrics) {
    const hasMetrics = expList.some((e) => (e.bullets || []).some((b) => b.hasMetric));
    checks.push({ label: 'Spotlight: Logros cuantificados', pass: hasMetrics });
    if (!hasMetrics) failures.push('Sin métricas verificables en experiencia');
  }
  if (r.spotAuthentic) {
    const noCliches = !(p.recruiterIntelligence?.aiClicheAlerts?.length);
    checks.push({ label: 'Spotlight: Sin clichés genéricos IA', pass: noCliches });
    if (!noCliches) failures.push('Contiene alertas de clichés IA');
  }

  // 6. Languages
  for (const lang of r.selectedLangs) {
    const langOk = allLangsLower.some((l) => l.includes(lang.toLowerCase()));
    checks.push({ label: `Idioma: ${lang}`, pass: langOk });
    if (!langOk) failures.push(`Idioma "${lang}"`);
  }

  // 7. Boolean terms evaluation
  const boolTerms = parseBooleanTerms(r.booleanQuery);
  const boolEval = boolTerms.map((term) => ({
    term,
    matched: corpus.includes(term.toLowerCase())
  }));
  const boolMatchedCount = boolEval.filter((b) => b.matched).length;
  const boolPct = boolEval.length ? Math.round((boolMatchedCount / boolEval.length) * 100) : 100;

  const passedCount = checks.filter((c) => c.pass).length;
  const totalCount = checks.length;
  const matchRatio = totalCount ? Math.round((passedCount / totalCount) * 100) : 100;
  const visible = failures.length === 0;

  return {
    checks,
    failures,
    missingSkillFixes,
    passedCount,
    totalCount,
    matchRatio,
    visible,
    boolTerms,
    boolEval,
    boolMatchedCount,
    boolPct
  };
}

function renderRecruiterView() {
  const p = state.profile;
  if (!p) return;
  const r = state.recruiter;
  const evalRes = evaluateRecruiterFilters();

  // Top Recruiter Chrome
  $('rec-project-title').textContent = `Contratación — ${p.primaryRole}`;
  $('rec-result-count').textContent = evalRes.visible ? '1 candidato visible' : '0 visibles (filtrado fuera)';
  $('rec-match-ratio').textContent = `Filtros: ${evalRes.passedCount}/${evalRes.totalCount} (${evalRes.matchRatio}%)`;
  $('rec-pipeline-status').textContent = `Etapa: ${r.pipelineStage}`;
  $('rec-bool-input').value = r.booleanQuery;

  // Layout mode
  const isSplit = r.layout === 'split';
  $('btn-rec-layout-split').setAttribute('aria-pressed', String(isSplit));
  $('btn-rec-layout-list').setAttribute('aria-pressed', String(!isSplit));
  $('rec-full-profile').hidden = !isSplit;

  // Left Filter Rail
  $('rec-filters-count').textContent = `${evalRes.totalCount} criterios activos · ${evalRes.passedCount} cumplidos`;
  $('rec-title-scope').value = r.titleScope;

  const titleCandidates = [...new Set([p.primaryRole, ...(p.openToRoles || [])].filter(Boolean))].slice(0, 5);
  $('rec-filter-titles').innerHTML = titleCandidates.map((t) => `
    <button type="button" class="rec-flt-btn" data-flt-title="${escapeHtml(t)}" aria-pressed="${r.selectedTitles.has(t)}">${escapeHtml(t)}</button>
  `).join('');

  const locCandidates = [...new Set([p.location, 'Remoto'].filter(Boolean))];
  $('rec-filter-locations').innerHTML = locCandidates.map((loc) => `
    <button type="button" class="rec-flt-btn" data-flt-loc="${escapeHtml(loc)}" aria-pressed="${r.selectedLocations.has(loc)}">${escapeHtml(loc)}</button>
  `).join('');

  const presentSkills = (p.allSkills || []).slice(0, 10);
  $('rec-filter-skills-present').innerHTML = presentSkills.map((sk) => `
    <button type="button" class="rec-flt-btn" data-flt-skill="${escapeHtml(sk)}" aria-pressed="${r.selectedSkills.has(sk)}">${escapeHtml(sk)}</button>
  `).join('');

  const missingSkills = (p.missingKeywords2026 || []).filter((k) => !(p.allSkills || []).includes(k));
  $('rec-filter-skills-missing').innerHTML = missingSkills.length
    ? missingSkills.map((sk) => `
        <button type="button" class="rec-flt-btn is-missing" data-flt-skill="${escapeHtml(sk)}" aria-pressed="${r.selectedSkills.has(sk)}">${escapeHtml(sk)}</button>
      `).join('')
    : `<span class="rec-filter-caption">Todas las keywords sugeridas están en tu perfil.</span>`;

  $('rec-min-years').value = String(r.minYears);
  $('rec-min-years-val').textContent = `Mín. ${r.minYears} años`;
  $('flt-spot-otw').checked = r.spotOtw;
  $('flt-spot-metrics').checked = r.spotMetrics;
  $('flt-spot-authentic').checked = r.spotAuthentic;

  const langList = (p.languages || []).map((l) => l.name);
  $('rec-filter-langs').innerHTML = langList.length
    ? langList.map((ln) => `
        <button type="button" class="rec-flt-btn" data-flt-lang="${escapeHtml(ln)}" aria-pressed="${r.selectedLangs.has(ln)}">${escapeHtml(ln)}</button>
      `).join('')
    : `<span class="rec-filter-caption">Sin idiomas registrados</span>`;

  $('rec-filter-bool-tokens').innerHTML = evalRes.boolEval.length
    ? evalRes.boolEval.map((b) => `
        <div class="rec-bool-row">
          <span class="${b.matched ? 'token-ok' : 'token-miss'}">${b.matched ? '✓' : '×'} ${escapeHtml(b.term)}</span>
          <span style="color:var(--muted);">${b.matched ? 'Match' : 'Ausente'}</span>
        </div>
      `).join('')
    : `<span class="rec-filter-caption">Escribe palabras clave en la barra superior.</span>`;

  // Verdict Banner
  const verdictEl = $('rec-verdict-bar');
  verdictEl.classList.toggle('is-pass', evalRes.visible);
  verdictEl.classList.toggle('is-blocked', !evalRes.visible);
  if (evalRes.visible) {
    $('rec-verdict-title').textContent = 'Visible en resultados de LinkedIn Recruiter';
    $('rec-verdict-detail').textContent = `Cumple ${evalRes.passedCount} de ${evalRes.totalCount} filtros aplicados y ${evalRes.boolMatchedCount}/${evalRes.boolEval.length} términos de la consulta booleana.`;
    $('rec-verdict-actions').innerHTML = `
      <button type="button" class="btn btn-secondary btn-sm" data-rec-action="editor">Ajustar en Editor</button>
    `;
  } else {
    $('rec-verdict-title').textContent = `Perfil excluido por ${evalRes.failures.length} filtro(s) aplicado(s)`;
    $('rec-verdict-detail').textContent = `No aparece en la búsqueda actual porque falla: ${evalRes.failures.join(' · ')}.`;
    const actionBtns = [];
    if (evalRes.missingSkillFixes.length > 0) {
      const firstMissing = evalRes.missingSkillFixes[0];
      actionBtns.push(`<button type="button" class="btn btn-primary btn-sm" data-rec-add-skill="${escapeHtml(firstMissing)}">+ Añadir "${escapeHtml(firstMissing)}" al perfil</button>`);
    }
    if (r.spotOtw && !state.openToWork) {
      actionBtns.push(`<button type="button" class="btn btn-primary btn-sm" data-rec-action="enable-otw">Activar #OpenToWork</button>`);
    }
    actionBtns.push(`<button type="button" class="btn btn-secondary btn-sm" data-rec-action="editor">Ir al Editor</button>`);
    $('rec-verdict-actions').innerHTML = actionBtns.join('');
  }

  // Highlighting terms = Boolean terms + active skill filters
  const highlightTerms = [...evalRes.boolTerms, ...r.selectedSkills];
  const hlCounter = { count: 0 };

  // 1. Exact LinkedIn Recruiter Search Result Preview Card
  const initials = getInitials(p.name);
  const avatarEl = $('rec-card-avatar');
  avatarEl.classList.toggle('has-otw', state.openToWork);
  if (state.avatarDataUrl) {
    avatarEl.replaceChildren(
      createSafeImage({ src: state.avatarDataUrl, alt: '', width: 58, height: 58 })
    );
  } else {
    avatarEl.textContent = initials;
  }

  const hl = getActiveHeadline();
  $('rec-card-name').textContent = p.name;
  $('rec-card-otw').hidden = !state.openToWork;
  $('rec-card-headline').innerHTML = highlightRecruiterText(hl, highlightTerms, hlCounter);
  $('rec-card-meta').textContent = `${p.location || 'Ubicación por confirmar'} · ${p.detectedTrack} · +${p.yearsExperience || 1} años de experiencia`;

  const foldOk = hl.length <= 220;
  const mobilePreview = hl.slice(0, 70);
  $('rec-fold-status').textContent = `Titular: ${hl.length}/220 chars · Primeros 70: "${mobilePreview}${hl.length > 70 ? '…' : ''}"${foldOk ? '' : ' (excede límite)'}`;

  const exp0 = p.experience?.[0];
  const exp1 = p.experience?.[1];
  $('rec-kv-current').innerHTML = exp0
    ? highlightRecruiterText(`${exp0.standardizedRole || exp0.role} en ${exp0.company} (${exp0.dates})`, highlightTerms, hlCounter)
    : escapeHtml(p.primaryRole);
  $('rec-kv-prev').innerHTML = exp1
    ? highlightRecruiterText(`${exp1.standardizedRole || exp1.role} en ${exp1.company} (${exp1.dates})`, highlightTerms, hlCounter)
    : '<span style="color:var(--muted);">—</span>';
  $('rec-kv-edu').textContent = p.education?.[0]
    ? `${p.education[0].degree}${p.education[0].institution ? ' · ' + p.education[0].institution : ''}`
    : '—';

  const allSkills = p.allSkills || [];
  const activeSkillsLower = new Set([...r.selectedSkills, ...evalRes.boolTerms].map((s) => s.toLowerCase()));
  const matchedSkills = allSkills.filter((sk) => activeSkillsLower.has(sk.toLowerCase()) || [...activeSkillsLower].some((term) => sk.toLowerCase().includes(term)));
  const otherSkills = allSkills.filter((sk) => !matchedSkills.includes(sk));

  $('rec-kv-skills').innerHTML = matchedSkills.length
    ? matchedSkills.slice(0, 6).map((s) => `<mark class="rec-hl">${escapeHtml(s)}</mark>`).join(' · ')
    : escapeHtml(allSkills.slice(0, 5).join(' · '));

  const prob6s = state.calibratedScreening?.signals?.find((s) => s.id === 'passes_6s_scan');
  $('rec-spotlight-line').innerHTML = [
    state.openToWork ? '<span class="rec-spotlight-ok">✓ Abierto a oportunidades</span>' : '<span>Modo pasivo (sin #OpenToWork)</span>',
    `<span class="rec-spotlight-ok">✓ ${matchedSkills.length}/${allSkills.length} aptitudes coinciden con búsqueda</span>`,
    prob6s ? `<span>Filtro 6s IA: <strong>${prob6s.value}%</strong></span>` : ''
  ].filter(Boolean).join('');

  $('rec-stage-select').value = r.pipelineStage;

  // 2. Full LinkedIn Recruiter Sheet KPIs & Tabs
  $('rec-kpi-skills').textContent = `Skills match: ${matchedSkills.length}/${Math.max(1, r.selectedSkills.size)}`;
  $('rec-kpi-bool').textContent = `Booleano: ${evalRes.boolPct}%`;
  $('rec-kpi-score').textContent = `Auditoría: ${Math.round(p.audit?.totalScore || 0)}/100`;

  document.querySelectorAll('.rec-sheet-tab').forEach((tab) => {
    const isActive = tab.dataset.recTab === r.activeTab;
    tab.setAttribute('aria-selected', String(isActive));
    tab.tabIndex = isActive ? 0 : -1;
  });
  $('rec-panel-profile').hidden = r.activeTab !== 'profile';
  $('rec-panel-screening').hidden = r.activeTab !== 'screening';
  $('rec-panel-activity').hidden = r.activeTab !== 'activity';

  // Tab 1: Full Profile
  $('rec-hl-filters').textContent = evalRes.visible
    ? `Supera todos los filtros activos (${evalRes.passedCount}/${evalRes.totalCount}). Alta prioridad para contacto.`
    : `Bloqueado en ${evalRes.failures.length} filtro(s): ${evalRes.failures.join(', ')}.`;
  $('rec-hl-roles').textContent = (p.openToRoles || [p.primaryRole]).join(' · ');
  $('rec-hl-market').textContent = p.recruiterIntelligence?.jobMatchSummary || 'Perfil alineado a búsqueda estándar de mercado.';

  $('rec-full-about').innerHTML = highlightRecruiterText(getActiveAbout(), highlightTerms, hlCounter);
  $('rec-exp-years-note').textContent = `(${p.yearsExperience || 1} años totales)`;

  $('rec-full-exp').innerHTML = (p.experience || []).map((exp) => {
    const title = exp.standardizedRole || exp.role;
    return `
      <li class="rec-exp-item">
        <span class="org-badge" style="width:38px;height:38px;">${escapeHtml(getInitials(exp.company || title))}</span>
        <div style="min-width:0;flex:1;">
          <p class="exp-role">${highlightRecruiterText(title, highlightTerms, hlCounter)}</p>
          <p class="exp-company">${escapeHtml(exp.company)} <span style="color:var(--muted);font-weight:400;">· ${escapeHtml(exp.dates)}${exp.location ? ' · ' + escapeHtml(exp.location) : ''}</span></p>
          <ul class="bullet-list" style="margin-top:0.4rem;">
            ${(exp.bullets || []).map((b) => `
              <li class="bullet-row">
                <span class="bullet-dot" aria-hidden="true">•</span>
                <span>${highlightRecruiterText(b.optimized, highlightTerms, hlCounter)}</span>
              </li>
            `).join('')}
          </ul>
          ${exp.linkedSkills?.length ? `<p class="linked-skills" style="margin-top:0.35rem;"><strong>Aptitudes del puesto:</strong> ${exp.linkedSkills.map((sk) => highlightRecruiterText(sk, highlightTerms, hlCounter)).join(' · ')}</p>` : ''}
        </div>
      </li>
    `;
  }).join('');

  $('rec-skills-matched').innerHTML = matchedSkills.length
    ? matchedSkills.map((sk) => `<span class="rec-skill-match-word">✓ ${escapeHtml(sk)}</span>`).join(' · ')
    : '<span style="color:var(--muted);">Ninguna aptitud coincide con los términos actuales.</span>';
  $('rec-skills-other').textContent = otherSkills.length ? otherSkills.join(' · ') : '—';

  $('rec-full-edu').innerHTML = [
    ...(p.education || []).map((ed) => `<li><strong>${escapeHtml(ed.degree)}</strong><p style="color:var(--muted);">${escapeHtml(ed.institution)}${ed.dates ? ' · ' + escapeHtml(ed.dates) : ''}</p></li>`),
    ...(p.certifications || []).map((c) => `<li>Certificación: ${escapeHtml(c)}</li>`)
  ].join('') || '<li style="color:var(--muted);">Sin datos educativos registrados.</li>';

  $('rec-full-lang').innerHTML = (p.languages || []).map((l) => `
    <li style="display:flex;justify-content:space-between;gap:0.5rem;">
      <strong>${escapeHtml(l.name)}</strong>
      <span style="color:var(--muted);">${escapeHtml(l.level)}</span>
    </li>
  `).join('') || '<li style="color:var(--muted);">Sin idiomas registrados.</li>';

  // Tab 2: Calibrated Screening
  const sc = state.calibratedScreening;
  $('rec-calibrated-grid').innerHTML = sc?.signals?.length
    ? sc.signals.map((sig) => {
        const col = sig.value >= 75 ? 'var(--success)' : (sig.value >= 50 ? 'var(--warning)' : 'var(--error)');
        return `
          <div class="signal-item">
            <div style="display:flex;justify-content:space-between;gap:0.4rem;align-items:baseline;">
              <strong>${escapeHtml(sig.label)}</strong>
              <span style="font-weight:700;color:${col};font-variant-numeric:tabular-nums;">${sig.value}%</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width:${sig.value}%;background:${col};"></div></div>
            <div style="display:flex;justify-content:space-between;margin-top:0.28rem;color:var(--muted);font-size:0.74rem;">
              <span>${escapeHtml(sig.verdict)}</span>
              <span>Confianza: ${sig.confidence}%</span>
            </div>
          </div>
        `;
      }).join('')
    : `<p class="sec-sub">Pulsa "Recalibrar evaluación IA" para ejecutar el screening calibrado sobre este perfil.</p>`;

  $('rec-std-title-note').textContent = p.recruiterIntelligence?.titleStandardizationNote || '';
  const cliches = p.recruiterIntelligence?.aiClicheAlerts || [];
  $('rec-cliches-box').innerHTML = cliches.length
    ? cliches.map((c) => `
        <div class="cliche-row">
          <span style="color:var(--warning);font-weight:700;">Cliché detectado: "${escapeHtml(c.phrase)}"</span>
          <span style="color:var(--muted);">${escapeHtml(c.reason)}</span>
          <span style="color:var(--success);font-weight:600;">Reemplazo sugerido: ${escapeHtml(c.replacement)}</span>
        </div>
      `).join('')
    : `<p style="color:var(--success);font-weight:600;">✓ Perfil libre de clichés genéricos detectables por reclutadores.</p>`;

  // Tab 3: Notes & InMail
  $('rec-notes-list').innerHTML = r.notes.length
    ? r.notes.map((n) => `
        <li class="rec-note-item">
          <p class="rec-note-meta">Reclutador · ${escapeHtml(n.time)}</p>
          <p>${escapeHtml(n.text)}</p>
        </li>
      `).join('')
    : `<li class="sec-sub">Aún no hay notas guardadas para este candidato.</li>`;

  $('rec-inmail-subject').textContent = r.inmailSubject;
  $('rec-inmail-body').textContent = r.inmailBody;

  // Update highlight counter in Recruiter top subbar
  $('rec-hl-count').textContent = `${hlCounter.count} coincidencias resaltadas`;
}

function buildMarkdownExport() {
  const p = state.profile;
  if (!p) return '';
  const hl = getActiveHeadline();
  const about = getActiveAbout();
  return [
    `# Perfil de LinkedIn 2026 — ${p.name}`,
    `> Puntuación de auditoría: ${p.audit?.totalScore ?? '-'}/100`,
    '',
    '## Cabecera',
    `- **Nombre:** ${p.name}`,
    `- **URL:** https://${(p.customSlug || '').replace(/^https?:\/\//, '')}`,
    `- **Ubicación:** ${p.location}`,
    `- **Titular (${hl.length}/220):** ${hl}`,
    '',
    '## Acerca de',
    about,
    '',
    '## Principales aptitudes (Top 5)',
    (p.top5Skills || []).join(' · '),
    '',
    '## Experiencia',
    ...(p.experience || []).flatMap((e) => [
      `### ${e.standardizedRole || e.role} — ${e.company}`,
      `*${e.dates}${e.location ? ' · ' + e.location : ''}*`,
      ...(e.bullets || []).map((b) => `- ${b.optimized}`),
      ''
    ]),
    '## Aptitudes SEO',
    (p.allSkills || []).join(', '),
    '',
    '## Educación y Certificaciones',
    ...(p.education || []).map((ed) => `- ${ed.degree}${ed.institution ? ' — ' + ed.institution : ''}`),
    ...(p.certifications || []).map((c) => `- [Certificación] ${c}`),
    '',
    '## Idiomas',
    ...(p.languages || []).map((l) => `- ${l.name}: ${l.level}`)
  ].join('\n');
}

/* API Loading & Transitions */
function setLoading(active, title = 'Creando perfil de LinkedIn con IA…', detail = 'Estructurando experiencia, variantes SEO, consulta booleana y vista LinkedIn Recruiter.') {
  $('loading-box').hidden = !active;
  $('loading-title').textContent = title;
  $('loading-detail').textContent = detail;
  if (active) $('upload-error').hidden = true;
}

function showUploadError(msg) {
  $('upload-error').textContent = msg;
  $('upload-error').hidden = false;
}

function activateProfileWorkspace(data, jobDescription = '') {
  state.profile = data.profile;
  state.calibratedScreening = data.calibratedScreening || null;
  state.sourceName = data.sourceName || 'Perfil generado con IA';
  state.jobDescription = jobDescription;
  state.model = data.models?.analysis || 'gemini-4-hydrogen';
  state.mode = 'optimized';
  state.headlineKey = 'seoImpact';
  state.customHeadline = null;
  state.customAbout = null;
  state.aiBannerDataUrl = '';
  state.aboutExpanded = false;

  initRecruiterStateFromProfile(state.profile);

  $('upload-view').hidden = true;
  $('simulator-view').hidden = false;
  $('workspace-controls').hidden = false;
  setWorkspaceView('editor');
  showToast(`Perfil listo para ${state.profile.name}. Puedes alternar a "Vista LinkedIn Recruiter" en la barra superior.`, 'success');
}

async function submitAnalysis({ file, cvText, sampleId }) {
  setLoading(
    true,
    'Analizando CV y generando perfil con IA…',
    'Extrayendo experiencia, creando variantes de titular, búsqueda booleana y screening calibrado de reclutadores.'
  );
  state.tone = $('init-tone').value;
  state.lang = $('init-lang').value;
  const targetRole = $('init-target-role').value.trim();
  const jobDescription = $('init-jd').value.trim();

  try {
    let result;
    if (file) {
      const fd = new FormData();
      fd.append('cv', file);
      fd.append('tone', state.tone);
      fd.append('lang', state.lang);
      if (targetRole) fd.append('targetRole', targetRole);
      if (jobDescription) fd.append('jobDescription', jobDescription);
      result = await fetchJson('/api/analyze-cv', { method: 'POST', body: fd }, 90_000);
    } else {
      result = await fetchJson('/api/analyze-cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cvText, sampleId, targetRole, jobDescription, tone: state.tone, lang: state.lang })
      }, 90_000);
    }

    const { res, data } = result;
    if (!res.ok) throw new Error(data.message || 'No se pudo procesar el CV.');
    activateProfileWorkspace(data, jobDescription);
  } catch (err) {
    showUploadError(err instanceof Error ? err.message : 'Error al conectar con el servidor.');
  } finally {
    setLoading(false);
  }
}

/* =========================================================
   EVENT LISTENERS
   ========================================================= */

/* Reusable ARIA Tabs Keyboard Navigation (ArrowLeft/ArrowRight/Home/End + roving tabindex) */
function bindTablistKeyboard(tablistSelector, onActivate) {
  const tablist = document.querySelector(tablistSelector);
  if (!tablist) return;
  tablist.addEventListener('keydown', (e) => {
    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex === -1 || !tabs.length) return;

    let nextIndex = -1;
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIndex = 0;
    else if (e.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === -1) return;

    e.preventDefault();
    const nextTab = tabs[nextIndex];
    onActivate(nextTab);
    nextTab.focus();
  });
}

/* Start View Tabs (Upload CV vs Create from Scratch) */
function switchStartTab(tabName) {
  const isScratch = tabName === 'scratch';
  const tabCv = $('tab-cv');
  const tabScratch = $('tab-scratch');
  tabCv.setAttribute('aria-selected', String(!isScratch));
  tabCv.tabIndex = isScratch ? -1 : 0;
  tabScratch.setAttribute('aria-selected', String(isScratch));
  tabScratch.tabIndex = isScratch ? 0 : -1;
  $('panel-cv').hidden = isScratch;
  $('panel-scratch').hidden = !isScratch;
  $('upload-error').hidden = true;
}
$('tab-cv').addEventListener('click', () => switchStartTab('cv'));
$('tab-scratch').addEventListener('click', () => switchStartTab('scratch'));
bindTablistKeyboard('.start-tabs', (tab) => {
  switchStartTab(tab.id === 'tab-scratch' ? 'scratch' : 'cv');
});
bindTablistKeyboard('.rec-sheet-tabs', (tab) => {
  if (!tab.dataset.recTab) return;
  state.recruiter.activeTab = tab.dataset.recTab;
  renderRecruiterView();
});

$('btn-fill-demo-scratch').addEventListener('click', () => {
  $('sc-name').value = 'Mateo Navarro Ruiz';
  $('sc-role').value = 'Senior Frontend & Design Systems Engineer';
  $('sc-seniority').value = 'Senior';
  $('sc-years').value = '6';
  $('sc-location').value = 'Barcelona, España (Híbrido / Remoto)';
  $('sc-skills').value = 'TypeScript, React, Next.js, Design Systems, Accessibility WCAG, Testing, GraphQL, Node.js, CI/CD';
  $('sc-background').value = `Actual (2023 - Presente): Frontend Tech Lead en VervePay (fintech B2B). Lidero un equipo de 4 ingenieros frontend. Construimos el Design System multi-marca usado por 6 squads, reduciendo tiempos de entrega de UI en 40% y mejorando Core Web Vitals (LCP de 3.8s a 1.4s).\nAnterior (2020 - 2023): Frontend Engineer en CloudMetrics. Migré el dashboard de analítica en tiempo real a React + TypeScript para +25,000 usuarios activos y establecí suite E2E con Playwright.`;
  $('sc-edu').value = 'Grado en Ingeniería del Software · Universitat Politècnica de Catalunya (2015-2019)';
  $('sc-lang-list').value = 'Español (Nativo), Inglés (C1), Catalán (Nativo)';
  $('sc-target-role').value = 'Staff Frontend Engineer';
});

$('scratch-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: $('sc-name').value.trim(),
    currentRole: $('sc-role').value.trim(),
    seniority: $('sc-seniority').value,
    yearsExperience: Number($('sc-years').value) || 1,
    location: $('sc-location').value.trim(),
    skills: $('sc-skills').value.trim(),
    background: $('sc-background').value.trim(),
    education: $('sc-edu').value.trim(),
    languages: $('sc-lang-list').value.trim(),
    targetRole: $('sc-target-role').value.trim(),
    portfolioUrl: $('sc-portfolio').value.trim(),
    jobDescription: $('sc-jd').value.trim(),
    tone: $('sc-tone').value,
    lang: $('sc-out-lang').value
  };

  if (!payload.name || !payload.currentRole || payload.background.length < 20) {
    showUploadError('Completa tu nombre, rol principal y una descripción breve de tu trayectoria o proyectos.');
    return;
  }

  state.tone = payload.tone;
  state.lang = payload.lang;
  setLoading(
    true,
    'Creando tu nuevo perfil de LinkedIn con IA…',
    'Redactando titular SEO, Acerca de sin clichés, experiencia en formato XYZ y simulación de LinkedIn Recruiter.'
  );

  try {
    const { res, data } = await fetchJson('/api/create-profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }, 90_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo crear el perfil con IA.');
    activateProfileWorkspace(data, payload.jobDescription);
  } catch (err) {
    showUploadError(err instanceof Error ? err.message : 'Error al conectar con el servidor.');
  } finally {
    setLoading(false);
  }
});

/* Upload CV Dropzone & Samples */
const dropzone = $('cv-dropzone');
const fileInput = $('cv-file-input');

dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('is-dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('is-dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) submitAnalysis({ file });
});
dropzone.addEventListener('click', (e) => {
  if (e.target.closest('label') || e.target === fileInput) return;
  fileInput.click();
});
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) submitAnalysis({ file });
  fileInput.value = '';
});

$('paste-cv-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const cvText = $('cv-raw-textarea').value.trim();
  if (cvText.length < 30) {
    showUploadError('Pega al menos unas líneas de tu CV antes de analizar.');
    return;
  }
  submitAnalysis({ cvText });
});

document.querySelectorAll('.sample-btn').forEach((btn) => {
  btn.addEventListener('click', () => submitAnalysis({ sampleId: btn.dataset.sample }));
});

/* Top Toolbar Toggle Switch & Navigation */
$('btn-toggle-recruiter').addEventListener('click', () => {
  setWorkspaceView(state.workspaceView === 'recruiter' ? 'editor' : 'recruiter');
});
$('btn-enter-recruiter-cta').addEventListener('click', () => setWorkspaceView('recruiter'));
$('btn-sidebar-recruiter').addEventListener('click', () => setWorkspaceView('recruiter'));
$('btn-rec-back-editor').addEventListener('click', () => setWorkspaceView('editor'));

$('btn-new-cv').addEventListener('click', () => {
  document.body.classList.remove('recruiter-mode');
  $('brand-wordmark').textContent = 'Simulador LinkedIn 2026';
  $('simulator-view').hidden = true;
  $('workspace-controls').hidden = true;
  $('upload-view').hidden = false;
  $('upload-error').hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('btn-mode-optimized').addEventListener('click', () => { state.mode = 'optimized'; renderProfile(); });
$('btn-mode-original').addEventListener('click', () => { state.mode = 'original'; renderProfile(); });

const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
function getStoredColorScheme() {
  try {
    const val = localStorage.getItem('color-scheme');
    return val === 'light' || val === 'dark' ? val : null;
  } catch {
    return null;
  }
}
function applyColorScheme(stored) {
  if (colorSchemeMeta) {
    colorSchemeMeta.setAttribute('content', stored || 'light dark');
  }
}
$('btn-theme-toggle').addEventListener('click', () => {
  const systemScheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const renderedScheme = getStoredColorScheme() || systemScheme;
  const targetScheme = renderedScheme === 'dark' ? 'light' : 'dark';
  const nextStored = targetScheme === systemScheme ? null : targetScheme;
  try {
    if (nextStored) localStorage.setItem('color-scheme', nextStored);
    else localStorage.removeItem('color-scheme');
  } catch {
    // Still apply theme even when storage is restricted.
  }
  applyColorScheme(nextStored);
});
window.addEventListener('storage', (e) => {
  if (e.key === 'color-scheme') {
    applyColorScheme(e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null);
  }
});

/* Recruiter Workspace Interactive Controls */
$('rec-search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  state.recruiter.booleanQuery = $('rec-bool-input').value.trim();
  renderRecruiterView();
});

$('btn-rec-reset-search').addEventListener('click', () => {
  if (!state.profile) return;
  state.recruiter.booleanQuery = state.profile.recruiterIntelligence?.booleanSearchQuery || `"${state.profile.primaryRole}"`;
  renderRecruiterView();
});

$('btn-rec-layout-split').addEventListener('click', () => {
  state.recruiter.layout = 'split';
  renderRecruiterView();
});
$('btn-rec-layout-list').addEventListener('click', () => {
  state.recruiter.layout = 'list';
  renderRecruiterView();
});

$('btn-rec-clear-filters').addEventListener('click', () => {
  if (!state.profile) return;
  initRecruiterStateFromProfile(state.profile);
  renderRecruiterView();
  showToast('Filtros de LinkedIn Recruiter restablecidos.');
});

$('rec-title-scope').addEventListener('change', (e) => {
  state.recruiter.titleScope = e.target.value;
  renderRecruiterView();
});

$('rec-min-years').addEventListener('input', (e) => {
  state.recruiter.minYears = Number(e.target.value) || 0;
  renderRecruiterView();
});

$('flt-spot-otw').addEventListener('change', (e) => {
  state.recruiter.spotOtw = e.target.checked;
  renderRecruiterView();
});
$('flt-spot-metrics').addEventListener('change', (e) => {
  state.recruiter.spotMetrics = e.target.checked;
  renderRecruiterView();
});
$('flt-spot-authentic').addEventListener('change', (e) => {
  state.recruiter.spotAuthentic = e.target.checked;
  renderRecruiterView();
});

function toggleSetItem(set, val) {
  if (set.has(val)) set.delete(val);
  else set.add(val);
}

$('recruiter-workspace').addEventListener('click', (e) => {
  const titleBtn = e.target.closest('button[data-flt-title]');
  if (titleBtn) {
    toggleSetItem(state.recruiter.selectedTitles, titleBtn.dataset.fltTitle);
    renderRecruiterView();
    return;
  }
  const locBtn = e.target.closest('button[data-flt-loc]');
  if (locBtn) {
    toggleSetItem(state.recruiter.selectedLocations, locBtn.dataset.fltLoc);
    renderRecruiterView();
    return;
  }
  const skillBtn = e.target.closest('button[data-flt-skill]');
  if (skillBtn) {
    toggleSetItem(state.recruiter.selectedSkills, skillBtn.dataset.fltSkill);
    renderRecruiterView();
    return;
  }
  const langBtn = e.target.closest('button[data-flt-lang]');
  if (langBtn) {
    toggleSetItem(state.recruiter.selectedLangs, langBtn.dataset.fltLang);
    renderRecruiterView();
    return;
  }
  const tabBtn = e.target.closest('button[data-rec-tab]');
  if (tabBtn) {
    state.recruiter.activeTab = tabBtn.dataset.recTab;
    renderRecruiterView();
    return;
  }
  const addSkBtn = e.target.closest('button[data-rec-add-skill]');
  if (addSkBtn && state.profile) {
    const sk = addSkBtn.dataset.recAddSkill;
    if (sk && !state.profile.allSkills.includes(sk)) {
      state.profile.allSkills.push(sk);
      renderRecruiterView();
      showToast(`Aptitud "${sk}" añadida al perfil. Ahora superas este filtro.`, 'success');
    }
    return;
  }
  const recAction = e.target.closest('button[data-rec-action]');
  if (recAction) {
    const act = recAction.dataset.recAction;
    if (act === 'editor') {
      setWorkspaceView('editor');
    } else if (act === 'enable-otw') {
      state.openToWork = true;
      renderRecruiterView();
      showToast('Marco #OpenToWork activado en tu perfil.', 'success');
    }
  }
});

$('rec-stage-select').addEventListener('change', (e) => {
  state.recruiter.pipelineStage = e.target.value;
  $('rec-pipeline-status').textContent = `Etapa: ${state.recruiter.pipelineStage}`;
  showToast(`Candidato movido a: ${state.recruiter.pipelineStage}`);
});

$('btn-rec-open-inmail').addEventListener('click', () => {
  state.recruiter.layout = 'split';
  state.recruiter.activeTab = 'activity';
  renderRecruiterView();
  $('rec-full-profile').scrollIntoView({ behavior: 'smooth', block: 'start' });
});

$('rec-note-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const txt = $('rec-note-input').value.trim();
  if (!txt) return;
  const now = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  state.recruiter.notes.unshift({ time: now, text: txt });
  $('rec-note-input').value = '';
  renderRecruiterView();
});

$('btn-rec-recalibrate').addEventListener('click', async () => {
  if (!state.profile) return;
  const btn = $('btn-rec-recalibrate');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Recalibrando IA…';
  try {
    const { res, data } = await fetchJson('/api/recruiter-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: state.profile,
        targetRole: state.profile.primaryRole,
        jobDescription: state.jobDescription
      })
    }, 60_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo recalibrar.');
    if (data.calibratedScreening) {
      state.calibratedScreening = data.calibratedScreening;
      renderRecruiterView();
      showToast('Evaluación calibrada actualizada con IA.', 'success');
    } else {
      showToast('El screening calibrado no devolvió señales en este intento.', 'error');
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error al recalibrar.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

$('btn-rec-gen-inmail').addEventListener('click', async () => {
  if (!state.profile) return;
  const btn = $('btn-rec-gen-inmail');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Generando InMail…';
  try {
    const { res, data } = await fetchJson('/api/generate-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: state.profile,
        goal: 'Contacto directo de reclutador para entrevista inicial',
        tone: state.tone,
        lang: state.lang
      })
    }, 60_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo generar InMail.');
    state.recruiter.inmailSubject = data.inmailSubject || state.recruiter.inmailSubject;
    state.recruiter.inmailBody = data.inmailMessage || state.recruiter.inmailBody;
    renderRecruiterView();
    showToast('InMail realista generado con IA.', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error generando InMail.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

/* Editor Actions: Banner, Avatar, Variants, Skills, Re-optimize */
$('btn-cycle-banner').addEventListener('click', () => {
  state.aiBannerDataUrl = '';
  state.svgBannerIdx = (state.svgBannerIdx + 1) % 4;
  renderProfile();
});

$('btn-ai-banner').addEventListener('click', async () => {
  if (!state.profile) return;
  const btn = $('btn-ai-banner');
  btn.setAttribute('aria-busy', 'true');
  const originalLabel = btn.textContent;
  btn.textContent = 'Generando banner IA…';
  try {
    const { res, data } = await fetchJson('/api/generate-banner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: state.profile.primaryRole,
        track: state.profile.detectedTrack,
        skills: state.profile.top5Skills
      })
    }, 75_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo generar el banner.');
    state.aiBannerDataUrl = data.dataUrl;
    renderProfile();
    showToast('Banner profesional generado con IA.', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error generando banner.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = originalLabel;
  }
});

$('btn-toggle-otw').addEventListener('click', () => { state.openToWork = !state.openToWork; renderProfile(); });
$('avatar-file-input').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => { state.avatarDataUrl = String(reader.result || ''); renderProfile(); };
  reader.readAsDataURL(file);
  e.target.value = '';
});

document.querySelectorAll('.variant-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.customHeadline = null;
    state.headlineKey = btn.dataset.variant;
    renderProfile();
  });
});

$('btn-toggle-about').addEventListener('click', () => { state.aboutExpanded = !state.aboutExpanded; renderProfile(); });

$('add-skill-form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!state.profile) return;
  const val = $('new-skill-input').value.trim();
  if (!val) return;
  if (!state.profile.allSkills.includes(val)) {
    state.profile.allSkills.push(val);
    renderProfile();
  }
  $('new-skill-input').value = '';
});

$('skills-wrap').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-rm-skill]');
  if (!btn || !state.profile) return;
  state.profile.allSkills.splice(Number(btn.dataset.rmSkill), 1);
  renderProfile();
});

$('missing-kw-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-add-kw]');
  if (!btn || !state.profile) return;
  const kw = btn.dataset.addKw;
  if (kw && !state.profile.allSkills.includes(kw)) {
    state.profile.allSkills.push(kw);
    renderProfile();
    showToast(`Aptitud "${kw}" añadida al perfil.`, 'success');
  }
});

$('reopt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.profile) return;
  const btn = $('btn-reopt');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Reescribiendo con IA…';
  state.tone = $('reopt-tone').value;
  state.lang = $('reopt-lang').value;
  const targetRole = $('reopt-role').value.trim();
  const customInstruction = $('reopt-instruction').value.trim();
  const jobDescription = $('reopt-jd').value.trim();
  state.jobDescription = jobDescription;

  try {
    const { res, data } = await fetchJson('/api/rewrite-section', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: state.profile,
        targetRole,
        customInstruction,
        jobDescription,
        tone: state.tone,
        lang: state.lang
      })
    }, 60_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo reescribir.');
    state.profile.headlineVariants = data.headlineVariants;
    state.profile.optimizedAbout = data.optimizedAbout;
    state.profile.openToRoles = data.openToRoles;
    if (data.recruiterOutreachNote && state.profile.recruiterIntelligence) {
      state.profile.recruiterIntelligence.recruiterOutreachNote = data.recruiterOutreachNote;
    }
    if (targetRole) state.profile.primaryRole = targetRole;
    state.customHeadline = null;
    state.customAbout = null;

    const { res: auditRes, data: auditData } = await fetchJson('/api/recruiter-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: state.profile, targetRole, jobDescription })
    }, 60_000);
    if (auditRes.ok && auditData.calibratedScreening) {
      state.calibratedScreening = auditData.calibratedScreening;
    }

    renderProfile();
    showToast('Titular, Acerca de y evaluación calibrada actualizados con IA.', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error al reescribir con IA.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

/* AI Experience Modal (Add or Enhance existing experience) */
const dlgAiExp = $('dialog-ai-exp');
function openAiExpModal(index = -1) {
  $('ai-exp-index').value = String(index);
  if (index >= 0 && state.profile?.experience?.[index]) {
    const exp = state.profile.experience[index];
    $('dexp-title').textContent = 'Mejorar experiencia con IA';
    $('ai-exp-role').value = exp.standardizedRole || exp.role || '';
    $('ai-exp-company').value = exp.company || '';
    $('ai-exp-dates').value = exp.dates || '';
    $('ai-exp-location').value = exp.location || '';
    $('ai-exp-notes').value = (exp.bullets || []).map((b) => `- ${b.optimized || b.original}`).join('\n');
  } else {
    $('dexp-title').textContent = 'Añadir nueva experiencia con IA';
    $('ai-exp-role').value = '';
    $('ai-exp-company').value = '';
    $('ai-exp-dates').value = '';
    $('ai-exp-location').value = state.profile?.location || '';
    $('ai-exp-notes').value = '';
  }
  dlgAiExp.showModal();
}

$('btn-add-exp-ai').addEventListener('click', () => openAiExpModal(-1));
$('exp-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-enhance-exp]');
  if (!btn) return;
  openAiExpModal(Number(btn.dataset.enhanceExp));
});
dlgAiExp.addEventListener('close', () => { dlgAiExp.returnValue = ''; });

$('ai-exp-form').addEventListener('submit', async (e) => {
  if (e.submitter?.getAttribute('formmethod') === 'dialog') return;
  e.preventDefault();
  if (!state.profile) return;
  const btn = $('btn-submit-ai-exp');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Optimizando con IA…';

  const idx = Number($('ai-exp-index').value);
  try {
    const { res, data } = await fetchJson('/api/enhance-experience', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: $('ai-exp-role').value.trim(),
        company: $('ai-exp-company').value.trim(),
        dates: $('ai-exp-dates').value.trim(),
        location: $('ai-exp-location').value.trim(),
        rawNotes: $('ai-exp-notes').value.trim(),
        targetRole: state.profile.primaryRole,
        tone: state.tone,
        lang: state.lang
      })
    }, 60_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo optimizar la experiencia.');

    if (idx >= 0 && idx < state.profile.experience.length) {
      state.profile.experience[idx] = data.experience;
    } else {
      state.profile.experience.unshift(data.experience);
    }
    for (const sk of data.experience.linkedSkills || []) {
      if (sk && !state.profile.allSkills.includes(sk)) {
        state.profile.allSkills.push(sk);
      }
    }
    dlgAiExp.close();
    renderProfile();
    showToast('Experiencia optimizada con fórmula XYZ y aptitudes vinculadas.', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error optimizando experiencia.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

/* AI Launch Post & InMail Modal */
const dlgAiPost = $('dialog-ai-post');
$('btn-open-post-ai').addEventListener('click', () => {
  if (!state.profile) return;
  dlgAiPost.showModal();
});
dlgAiPost.addEventListener('close', () => { dlgAiPost.returnValue = ''; });
$('btn-run-post-ai').addEventListener('click', async () => {
  if (!state.profile) return;
  const btn = $('btn-run-post-ai');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Redactando con IA…';
  try {
    const { res, data } = await fetchJson('/api/generate-post', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: state.profile,
        goal: $('ai-post-goal').value.trim(),
        tone: state.tone,
        lang: state.lang
      })
    }, 60_000);
    if (!res.ok) throw new Error(data.message || 'No se pudo generar la publicación.');
    const fullPost = `${data.hook}\n\n${data.body}\n\n${(data.hashtags || []).join(' ')}`;
    $('ai-post-text').textContent = fullPost;
    $('ai-post-inmail-subj').textContent = `Asunto: ${data.inmailSubject || ''}`;
    $('ai-post-inmail-body').textContent = data.inmailMessage || '';
    $('ai-post-output').hidden = false;

    state.recruiter.inmailSubject = data.inmailSubject || state.recruiter.inmailSubject;
    state.recruiter.inmailBody = data.inmailMessage || state.recruiter.inmailBody;
    showToast('Publicación e InMail generados con IA.', 'success');
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Error generando contenido.', 'error');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

/* Header, About & Export Modals */
const dlgHeader = $('dialog-header');
function openHeaderModal() {
  if (!state.profile) return;
  $('edit-name').value = state.profile.name || '';
  $('edit-headline').value = getActiveHeadline();
  $('edit-location').value = state.profile.location || '';
  $('edit-slug').value = state.profile.customSlug || '';
  $('edit-portfolio').value = state.profile.portfolioUrl || '';
  dlgHeader.showModal();
}
$('btn-edit-header').addEventListener('click', openHeaderModal);
dlgHeader.addEventListener('close', () => {
  const rv = dlgHeader.returnValue;
  dlgHeader.returnValue = '';
  if (rv === 'save' && state.profile) {
    state.profile.name = $('edit-name').value.trim() || state.profile.name;
    state.customHeadline = $('edit-headline').value.trim();
    state.profile.location = $('edit-location').value.trim();
    state.profile.customSlug = $('edit-slug').value.trim();
    state.profile.portfolioUrl = $('edit-portfolio').value.trim();
    renderProfile();
  }
});

const dlgAbout = $('dialog-about');
$('btn-edit-about').addEventListener('click', () => {
  if (!state.profile) return;
  $('edit-about').value = getActiveAbout();
  dlgAbout.showModal();
});
dlgAbout.addEventListener('close', () => {
  const rv = dlgAbout.returnValue;
  dlgAbout.returnValue = '';
  if (rv === 'save' && state.profile) {
    state.customAbout = $('edit-about').value.trim();
    renderProfile();
  }
});

const dlgExport = $('dialog-export');
$('btn-open-export').addEventListener('click', () => {
  if (!state.profile) return;
  $('export-pre').textContent = buildMarkdownExport();
  dlgExport.showModal();
});
dlgExport.addEventListener('close', () => { dlgExport.returnValue = ''; });
$('btn-download-md').addEventListener('click', () => {
  if (!state.profile) return;
  const md = buildMarkdownExport();
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `linkedin-${(state.profile.name || 'perfil').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('action-list').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-jump]');
  if (!btn) return;
  const target = btn.dataset.jump;
  if (target === 'header') openHeaderModal();
  else if (target === 'about') $('btn-edit-about').click();
  else if (target === 'avatar') $('avatar-file-input').click();
  else if (target === 'banner') $('btn-ai-banner').click();
  else if (target === 'skills') $('new-skill-input').focus();
  else if (target === 'exp') $('h-exp').scrollIntoView({ behavior: 'smooth' });
});
