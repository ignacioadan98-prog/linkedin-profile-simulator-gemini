import { clearAccessToken, getAccessToken } from './firebase-client.js';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export const GOOGLE_EXPORT_MAP = {
  'application/vnd.google-apps.document': {
    exportMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ext: '.docx',
    label: 'Google Doc'
  },
  'application/vnd.google-apps.spreadsheet': {
    exportMime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ext: '.xlsx',
    label: 'Google Sheet'
  },
  'application/vnd.google-apps.presentation': {
    exportMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ext: '.pptx',
    label: 'Google Slides'
  }
};

export const SUPPORTED_BINARY_MIMES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/markdown',
  'text/csv',
  'image/png',
  'image/jpeg',
  'image/webp'
];

export class DriveAuthRequiredError extends Error {
  constructor(message = 'Conecta tu cuenta de Google Drive para continuar.') {
    super(message);
    this.name = 'DriveAuthRequiredError';
  }
}

function requireToken() {
  const token = getAccessToken();
  if (!token) {
    throw new DriveAuthRequiredError();
  }
  return token;
}

async function driveFetch(url, options = {}) {
  const token = requireToken();
  const headers = new Headers(options.headers || {});
  headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(url, { ...options, headers });
  if (res.status === 401) {
    clearAccessToken();
    throw new DriveAuthRequiredError('Tu sesión de Google Drive expiró. Vuelve a autorizar con Google.');
  }
  if (!res.ok) {
    let detail = `Error HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // Ignore non-JSON error bodies
    }
    throw new Error(`Google Drive: ${detail}`);
  }
  return res;
}

function escapeDriveQueryValue(val) {
  return String(val || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function getDriveMimeBadge(mimeType) {
  if (GOOGLE_EXPORT_MAP[mimeType]) return GOOGLE_EXPORT_MAP[mimeType].label;
  switch (mimeType) {
    case 'application/pdf':
      return 'PDF';
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return 'DOCX';
    case 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':
      return 'XLSX';
    case 'application/vnd.openxmlformats-officedocument.presentationml.presentation':
      return 'PPTX';
    case 'text/markdown':
      return 'MD';
    case 'text/plain':
      return 'TXT';
    case 'text/csv':
      return 'CSV';
    case 'image/png':
    case 'image/jpeg':
    case 'image/webp':
      return 'IMG';
    default:
      return 'DOC';
  }
}

/**
 * List supported files from Google Drive (search + type filter).
 */
export async function listDriveFiles({ search = '', filter = 'all', pageSize = 25 } = {}) {
  const clauses = ['trashed = false'];

  if (filter === 'pdf-word') {
    clauses.push(
      "(mimeType = 'application/pdf' or mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' or mimeType = 'application/vnd.google-apps.document')"
    );
  } else if (filter === 'workspace') {
    clauses.push(
      "(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/vnd.google-apps.presentation')"
    );
  } else if (filter === 'images') {
    clauses.push("(mimeType = 'image/png' or mimeType = 'image/jpeg' or mimeType = 'image/webp')");
  } else {
    const allMimes = [...Object.keys(GOOGLE_EXPORT_MAP), ...SUPPORTED_BINARY_MIMES];
    clauses.push(`(${allMimes.map((m) => `mimeType = '${m}'`).join(' or ')})`);
  }

  const trimmed = String(search || '').trim();
  if (trimmed) {
    clauses.push(`name contains '${escapeDriveQueryValue(trimmed)}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: String(Math.max(1, Math.min(50, pageSize))),
    orderBy: 'modifiedTime desc',
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink)'
  });

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = await res.json();
  return Array.isArray(data.files) ? data.files : [];
}

/**
 * Download a Drive file (or export Google Docs/Sheets/Slides) into a browser File object
 * ready for our multimodal Gemini analysis endpoints.
 */
export async function downloadDriveFileAsBrowserFile(driveFile) {
  const exportCfg = GOOGLE_EXPORT_MAP[driveFile.mimeType];
  let res;
  let filename = driveFile.name || 'documento';
  let finalMime = driveFile.mimeType || 'application/octet-stream';

  if (exportCfg) {
    const params = new URLSearchParams({ mimeType: exportCfg.exportMime });
    res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(driveFile.id)}/export?${params.toString()}`);
    finalMime = exportCfg.exportMime;
    if (!filename.toLowerCase().endsWith(exportCfg.ext)) {
      filename = `${filename}${exportCfg.ext}`;
    }
  } else {
    res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(driveFile.id)}?alt=media`);
  }

  const blob = await res.blob();
  return new File([blob], filename, { type: finalMime, lastModified: Date.now() });
}

/**
 * Find an existing non-trashed file in Drive by exact name (to ask confirmation before overwriting).
 */
export async function findDriveFileByName(name) {
  const q = `name = '${escapeDriveQueryValue(name)}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    pageSize: '1',
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime)'
  });
  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = await res.json();
  return data.files?.[0] || null;
}

/**
 * Create a new file (Markdown or Google Doc) in Google Drive via multipart upload.
 */
export async function createDriveFile({ name, content, asGoogleDoc = true }) {
  const boundary = `drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata = {
    name,
    mimeType: asGoogleDoc ? 'application/vnd.google-apps.document' : 'text/markdown'
  };
  const contentType = asGoogleDoc ? 'text/plain; charset=UTF-8' : 'text/markdown; charset=UTF-8';

  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,webViewLink,modifiedTime'
  });

  const res = await driveFetch(`${DRIVE_UPLOAD_BASE}/files?${params.toString()}`, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body
  });
  return res.json();
}

/**
 * Overwrite/update an existing file in Google Drive (MUST ONLY be called after explicit user confirmation).
 */
export async function updateDriveFileContent(fileId, { name, content, asGoogleDoc = true }) {
  const boundary = `drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const metadata = { name };
  const contentType = asGoogleDoc ? 'text/plain; charset=UTF-8' : 'text/markdown; charset=UTF-8';

  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentType}\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const params = new URLSearchParams({
    uploadType: 'multipart',
    fields: 'id,name,mimeType,webViewLink,modifiedTime'
  });

  const res = await driveFetch(`${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(fileId)}?${params.toString()}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`
    },
    body
  });
  return res.json();
}

/**
 * Move a file in Google Drive to Trash (MUST ONLY be called after explicit user confirmation).
 */
export async function trashDriveFile(fileId) {
  const res = await driveFetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true })
  });
  return res.json();
}
