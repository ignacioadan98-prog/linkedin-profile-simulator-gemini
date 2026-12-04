const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

/* Accessible Copy Button (Invoker Commands + click fallback + VoiceOver dedup) */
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
  headlineKey: 'seoImpact',
  customHeadline: null,
  customAbout: null,
  aboutExpanded: false,
  openToWork: false,
  avatarDataUrl: '',
  aiBannerDataUrl: '',
  svgBannerIdx: 0,
  tone: 'modern',
  lang: 'es'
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
    return p.originalSummary || 'Tu CV no incluía un resumen profesional. Activa "Optimizado IA" para ver la versión generada por Gemini.';
  }
  return state.customAbout ?? p.optimizedAbout;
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
    <text x="1140" y="138" text-anchor="end" fill="#ffffff" font-family="system-ui, sans-serif" font-size="30" font-weight="700">${role}</text>
    <text x="1140" y="180" text-anchor="end" fill="#ffffff" fill-opacity="0.86" font-family="system-ui, sans-serif" font-size="16">${tags}</text>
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
    ? `Optimizado con IA · Área: ${p.detectedTrack} · ${p.experience.length} puestos analizados`
    : 'Vista comparativa del contenido original del CV';
  $('model-badge').textContent = state.model;

  // Banner
  if (state.aiBannerDataUrl) {
    $('banner-visual').innerHTML = `<img src="${escapeHtml(state.aiBannerDataUrl)}" alt="Banner profesional generado con Nano Banana 2.1">`;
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

  if (p.portfolioUrl) {
    $('portfolio-wrap').hidden = false;
    $('portfolio-link').href = p.portfolioUrl;
    $('portfolio-link').textContent = p.portfolioUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 32);
    $('hero-cta-third').textContent = 'Ver portafolio';
  } else {
    $('portfolio-wrap').hidden = true;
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

  // 2026 Recruiter Intelligence Card
  const intel = p.recruiterIntelligence || {};
  $('bool-query').textContent = intel.booleanSearchQuery || '';
  $('bool-tokens').innerHTML = (intel.booleanTokens || []).map((t) => `
    <span class="badge ${t.matched ? 'tint-success' : 'tint-warning'}" title="${escapeHtml(t.foundIn)}">
      ${t.matched ? '✓' : '×'} ${escapeHtml(t.term)} <span style="opacity:0.8;font-weight:400;">(${escapeHtml(t.foundIn)})</span>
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
    : `<p style="color:var(--success);font-weight:600;">✓ Sin clichés genéricos detectados en el CV.</p>`;

  $('outreach-note').textContent = intel.recruiterOutreachNote || '';
  $('title-std-note').textContent = intel.titleStandardizationNote ? `Títulos estándar: ${intel.titleStandardizationNote}` : '';
  $('job-match-text').textContent = intel.jobMatchSummary || '';

  // Featured
  $('featured-grid').innerHTML = (p.featuredSuggestions || []).map((f) => `
    <div class="featured-card">
      <div>
        <span class="badge">${escapeHtml(f.type)}</span>
        <p class="featured-title">${escapeHtml(f.title)}</p>
        <p class="featured-desc">${escapeHtml(f.description)}</p>
      </div>
      <span class="link-text" style="font-size:0.75rem;">Sugerencia destacada →</span>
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
  $('top5-skills').innerHTML = top5.map((s) => `<span class="badge">${escapeHtml(s)}</span>`).join('');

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
              <h3 class="exp-role">${escapeHtml(displayRole)} ${roleChanged ? `<span class="badge tint-brand" style="font-weight:600;margin-left:0.25rem;">Título estándar (CV: ${escapeHtml(exp.role)})</span>` : ''}</h3>
              <p class="exp-company">${escapeHtml(exp.company)}</p>
              <p class="exp-dates">${escapeHtml(exp.dates)}${exp.location ? ' · ' + escapeHtml(exp.location) : ''}</p>
            </div>
          </div>
          <span class="copy-wrap">
            <button type="button" class="btn btn-secondary btn-icon copy-btn" command="--copy" commandfor="${copyId}" aria-label="Copiar experiencia ${escapeHtml(exp.role)}">
              <svg class="icon-copy" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
              <svg class="icon-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            </button>
            <span class="copy-tip" role="status"></span>
          </span>
        </div>
        <div id="${copyId}" class="visually-hidden">${escapeHtml(plain)}</div>
        <ul class="bullet-list">
          ${(exp.bullets || []).map((b) => `
            <li class="bullet-row">
              <span class="bullet-dot" aria-hidden="true">•</span>
              <div>
                <span>${escapeHtml(isOpt ? b.optimized : b.original)}</span>
                ${isOpt && b.hasMetric ? ' <span class="badge tint-success">Métrica ✓</span>' : ''}
                ${isOpt && b.improved ? ' <span class="badge tint-brand">Optimizado IA</span>' : ''}
                ${isOpt && !b.hasMetric && b.metricSuggestion ? `<span class="metric-hint">Sugerencia: ${escapeHtml(b.metricSuggestion)}</span>` : ''}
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
    : `<li style="color:var(--muted);">No se detectó educación en el CV.</li>`;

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
  $('score-tier').className = `badge ${score >= 82 ? 'tint-success' : (score >= 60 ? 'tint-warning' : 'tint-error')}`;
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

  // Calibrated Screening (gemini-decision-1)
  const sc = state.calibratedScreening;
  if (sc && sc.signals?.length) {
    $('screening-card').hidden = false;
    $('screen-overall').textContent = `${sc.overallReadiness}% Listo`;
    $('screen-overall').className = `badge ${sc.overallReadiness >= 80 ? 'tint-success' : (sc.overallReadiness >= 60 ? 'tint-warning' : 'tint-error')}`;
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

  // Recruiter Preview
  if (state.avatarDataUrl) {
    $('rec-avatar').innerHTML = `<img src="${escapeHtml(state.avatarDataUrl)}" alt="">`;
  } else {
    $('rec-avatar').textContent = initials;
  }
  $('rec-name').textContent = p.name;
  $('rec-headline').textContent = hl.length > 78 ? hl.slice(0, 76).trimEnd() + '…' : hl;
  $('rec-location').textContent = p.location || '';
  $('rec-current').textContent = p.experience?.[0]
    ? `${p.experience[0].standardizedRole || p.experience[0].role}${p.experience[0].company ? ' en ' + p.experience[0].company : ''}`
    : p.primaryRole;
  $('rec-tags').innerHTML = top5.slice(0, 4).map((s) => `<span class="badge tint-brand">${escapeHtml(s)}</span>`).join('');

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

function buildMarkdownExport() {
  const p = state.profile;
  if (!p) return '';
  const hl = getActiveHeadline();
  const about = getActiveAbout();
  return [
    `# Perfil de LinkedIn 2026 — ${p.name}`,
    `> Generado con Gemini (${state.model}) · Puntuación: ${p.audit?.totalScore ?? '-'}/100`,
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
      `### ${e.role} — ${e.company}`,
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

/* API Calls */
function setLoading(active, title = 'Analizando CV con Gemini 4 Hydrogen…', detail = 'Extrayendo experiencia, redactando variantes SEO del titular y calculando puntuación de reclutadores.') {
  $('loading-box').hidden = !active;
  $('loading-title').textContent = title;
  $('loading-detail').textContent = detail;
  if (active) $('upload-error').hidden = true;
}

function showUploadError(msg) {
  $('upload-error').textContent = msg;
  $('upload-error').hidden = false;
}

async function submitAnalysis({ file, cvText, sampleId }) {
  setLoading(
    true,
    'Analizando CV con Gemini 4 Hydrogen + Decisions API…',
    'Evaluando búsqueda booleana 2026, filtro anti-clichés IA, logros cuantificados y probabilidades calibradas de reclutadores.'
  );
  state.tone = $('init-tone').value;
  state.lang = $('init-lang').value;
  const targetRole = $('init-target-role').value.trim();
  const jobDescription = $('init-jd').value.trim();
  state.jobDescription = jobDescription;

  try {
    let res;
    if (file) {
      const fd = new FormData();
      fd.append('cv', file);
      fd.append('tone', state.tone);
      fd.append('lang', state.lang);
      if (targetRole) fd.append('targetRole', targetRole);
      if (jobDescription) fd.append('jobDescription', jobDescription);
      res = await fetch('/api/analyze-cv', { method: 'POST', body: fd });
    } else {
      res = await fetch('/api/analyze-cv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cvText, sampleId, targetRole, jobDescription, tone: state.tone, lang: state.lang })
      });
    }

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'No se pudo procesar el CV.');
    }

    state.profile = data.profile;
    state.calibratedScreening = data.calibratedScreening || null;
    state.sourceName = data.sourceName;
    state.model = data.models?.screening
      ? `${data.models.analysis} + ${data.models.screening}`
      : (data.models?.analysis || 'gemini-4-hydrogen');
    state.mode = 'optimized';
    state.headlineKey = 'seoImpact';
    state.customHeadline = null;
    state.customAbout = null;
    state.aiBannerDataUrl = '';
    state.aboutExpanded = false;

    $('upload-view').hidden = true;
    $('simulator-view').hidden = false;
    $('workspace-controls').hidden = false;
    renderProfile();
    announce(`Perfil de LinkedIn generado con Gemini para ${state.profile.name}.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) {
    showUploadError(err instanceof Error ? err.message : 'Error al conectar con el servidor.');
  } finally {
    setLoading(false);
  }
}

/* Health Check */
async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    const pill = $('api-status-pill');
    if (data.geminiConfigured) {
      pill.classList.add('is-online');
      $('api-status-text').textContent = `Gemini activo (${data.models.analysis})`;
      $('api-key-warning').hidden = true;
    } else {
      pill.classList.remove('is-online');
      $('api-status-text').textContent = 'Falta GEMINI_API_KEY';
      $('api-key-warning').hidden = false;
    }
  } catch {
    $('api-status-text').textContent = 'Servidor desconectado';
  }
}

/* Event Listeners */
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

$('btn-new-cv').addEventListener('click', () => {
  $('simulator-view').hidden = true;
  $('workspace-controls').hidden = true;
  $('upload-view').hidden = false;
  $('upload-error').hidden = true;
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

$('btn-mode-optimized').addEventListener('click', () => { state.mode = 'optimized'; renderProfile(); });
$('btn-mode-original').addEventListener('click', () => { state.mode = 'original'; renderProfile(); });

$('btn-theme-toggle').addEventListener('click', () => {
  const root = document.documentElement;
  const current = root.getAttribute('data-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const next = current ? (current === 'dark' ? 'light' : 'dark') : (prefersDark ? 'light' : 'dark');
  root.setAttribute('data-theme', next);
});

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
  btn.textContent = 'Generando con Nano Banana 2.1…';
  try {
    const res = await fetch('/api/generate-banner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: state.profile.primaryRole,
        track: state.profile.detectedTrack,
        skills: state.profile.top5Skills
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'No se pudo generar el banner.');
    state.aiBannerDataUrl = data.dataUrl;
    renderProfile();
    announce('Banner profesional generado con Nano Banana 2.1.');
  } catch (err) {
    announce(err instanceof Error ? err.message : 'Error generando banner.');
    alert(err instanceof Error ? err.message : 'Error generando banner.');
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
  }
});

$('reopt-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.profile) return;
  const btn = $('btn-reopt');
  btn.setAttribute('aria-busy', 'true');
  const orig = btn.textContent;
  btn.textContent = 'Reescribiendo + calibrando…';
  state.tone = $('reopt-tone').value;
  state.lang = $('reopt-lang').value;
  const targetRole = $('reopt-role').value.trim();
  const jobDescription = $('reopt-jd').value.trim();
  state.jobDescription = jobDescription;

  try {
    const res = await fetch('/api/rewrite-section', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: state.profile, targetRole, jobDescription, tone: state.tone, lang: state.lang })
    });
    const data = await res.json();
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

    // Re-run calibrated Decisions API screening on updated copy
    const auditRes = await fetch('/api/recruiter-audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ profile: state.profile, targetRole, jobDescription })
    });
    if (auditRes.ok) {
      const auditData = await auditRes.json();
      if (auditData.calibratedScreening) state.calibratedScreening = auditData.calibratedScreening;
    }

    renderProfile();
    announce('Titular, Acerca de y screening calibrado actualizados con Gemini.');
  } catch (err) {
    alert(err instanceof Error ? err.message : 'Error al reescribir con Gemini.');
  } finally {
    btn.removeAttribute('aria-busy');
    btn.textContent = orig;
  }
});

/* Modals */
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

checkHealth();
