import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

export const OperationType = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write'
});

export const SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts'
];

let firebaseApp = null;
let auth = null;
let db = null;
let googleProvider = null;
let initPromise = null;
let configAvailable = false;
let activeProjectId = '';
let activeDatabaseId = '';
let isSigningIn = false;
// Cache OAuth access token strictly in memory (never localStorage/sessionStorage)
let cachedAccessToken = null;

export function handleFirestoreError(error, operationType, path) {
  const user = auth?.currentUser || null;
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: user?.uid || null,
      email: user?.email || null,
      emailVerified: Boolean(user?.emailVerified),
      isAnonymous: Boolean(user?.isAnonymous),
      tenantId: user?.tenantId || null,
      providerInfo: (user?.providerData || []).map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      }))
    },
    operationType,
    path
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function formatFirestoreUserError(err, fallback = 'No se pudo completar la operación en la nube.') {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (/quota exceeded|resource-exhausted/i.test(raw)) {
    const upgradeUrl =
      activeProjectId && activeDatabaseId
        ? ` Puedes revisar tu base de datos en https://console.firebase.google.com/project/${activeProjectId}/firestore/databases/${activeDatabaseId}/data?openUpgradeDialog=true`
        : '';
    return `Se alcanzó el límite diario gratuito de Firestore (se restablece a medianoche hora del Pacífico).${upgradeUrl}`;
  }
  if (/permission-denied|insufficient permissions/i.test(raw)) {
    return 'Permiso denegado en Firestore. Verifica que tu sesión de Google siga activa.';
  }
  if (/offline|unavailable|network/i.test(raw)) {
    return 'Sin conexión con la base de datos en la nube. Verifica tu conexión a internet.';
  }
  if (/popup-closed-by-user|cancelled-popup-request/i.test(raw)) {
    return 'Inicio de sesión cancelado.';
  }
  if (/popup-blocked/i.test(raw)) {
    return 'El navegador bloqueó la ventana de Google Sign-In. Permite ventanas emergentes e intenta nuevamente.';
  }
  return fallback;
}

async function testConnection() {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration: Firestore client is offline.');
    }
    // Permission-denied on the probe path confirms live connectivity to Firestore.
  }
}

export async function initFirebase() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
      if (!res.ok) {
        configAvailable = false;
        return { ready: false };
      }
      const cfg = await res.json();
      if (!cfg?.apiKey || !cfg?.projectId) {
        configAvailable = false;
        return { ready: false };
      }

      firebaseApp = initializeApp(cfg);
      auth = getAuth(firebaseApp);
      const dbId = typeof cfg.firestoreDatabaseId === 'string' && cfg.firestoreDatabaseId.trim()
        ? cfg.firestoreDatabaseId.trim()
        : undefined;
      try {
        db = dbId
          ? initializeFirestore(firebaseApp, { experimentalAutoDetectLongPolling: true }, dbId)
          : initializeFirestore(firebaseApp, { experimentalAutoDetectLongPolling: true });
      } catch {
        db = dbId ? getFirestore(firebaseApp, dbId) : getFirestore(firebaseApp);
      }
      activeProjectId = cfg.projectId || '';
      activeDatabaseId = dbId || '(default)';
      googleProvider = new GoogleAuthProvider();
      for (const scope of SCOPES) {
        googleProvider.addScope(scope);
      }
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      configAvailable = true;

      // Validate connectivity asynchronously without blocking startup
      testConnection();
      return { ready: true, projectId: activeProjectId, databaseId: activeDatabaseId };
    } catch (err) {
      console.error('Firebase initialization failed:', err);
      configAvailable = false;
      return { ready: false };
    }
  })();
  return initPromise;
}

export function isFirebaseAvailable() {
  return configAvailable && Boolean(auth && db);
}

export function getCurrentUser() {
  return auth?.currentUser || null;
}

export function getAccessToken() {
  return cachedAccessToken;
}

export function hasAccessToken() {
  return Boolean(cachedAccessToken);
}

export function clearAccessToken() {
  cachedAccessToken = null;
}

export function subscribeAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedAccessToken = null;
    } else if (!cachedAccessToken && !isSigningIn) {
      // Session restored without in-memory Drive OAuth token; keep null until explicit user reconnect
      cachedAccessToken = null;
    }
    callback(user || null);
  });
}

export async function signInWithGoogle() {
  await initFirebase();
  if (!auth || !googleProvider) {
    throw new Error('Firebase Auth no está disponible.');
  }
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedAccessToken = credential.accessToken;
    }
    return result?.user || null;
  } finally {
    isSigningIn = false;
  }
}

export async function signOutUser() {
  cachedAccessToken = null;
  if (!auth) return;
  await signOut(auth);
}

/* ==================== SANITIZATION HELPERS ==================== */
function truncateStr(val, maxLen, fallback = '') {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return fallback;
  return s.slice(0, maxLen);
}

function generateSafeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 96);
}

function stripUndefinedDeep(value, depth = 0) {
  if (depth > 8 || value === null || value === undefined) return null;
  if (typeof value === 'string') {
    // Never store giant base64 image payloads in Firestore documents
    if (value.startsWith('data:image/') && value.length > 1000) return '';
    return value.slice(0, 6000);
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value
      .slice(0, 60)
      .map((item) => stripUndefinedDeep(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined || typeof v === 'function') continue;
      const cleanVal = stripUndefinedDeep(v, depth + 1);
      if (cleanVal !== undefined) out[k] = cleanVal;
    }
    return out;
  }
  return null;
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function sanitizeRecruiterNotes(notes) {
  if (!Array.isArray(notes)) return [];
  return notes.slice(0, 30).map((n) => ({
    time: truncateStr(n?.time, 40, ''),
    text: truncateStr(n?.text, 1000, '')
  })).filter((n) => n.text.length > 0);
}

function sanitizeQaHistory(history) {
  if (!Array.isArray(history)) return [];
  return history.slice(-30).map((item) => {
    const clean = {
      role: item?.role === 'assistant' ? 'assistant' : 'user',
      text: truncateStr(item?.text, 3000, '')
    };
    if (Array.isArray(item?.citations)) {
      clean.citations = item.citations.slice(0, 10).map((c) => ({
        filename: truncateStr(c?.filename, 180, ''),
        location: truncateStr(c?.location, 120, ''),
        excerpt: truncateStr(c?.excerpt, 500, '')
      }));
    }
    if (typeof item?.notFoundInDocuments === 'boolean') {
      clean.notFoundInDocuments = item.notFoundInDocuments;
    }
    if (Array.isArray(item?.followUpSuggestions)) {
      clean.followUpSuggestions = item.followUpSuggestions.slice(0, 5).map((q) => truncateStr(q, 240, '')).filter(Boolean);
    }
    return clean;
  }).filter((item) => item.text.length > 0);
}

/* ==================== /users/{userId} ==================== */
export async function ensureUserProfileDoc(user) {
  if (!db || !user?.uid || !user?.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = truncateStr(user.displayName || user.email.split('@')[0], 120, 'Usuario');
  const email = truncateStr(user.email, 254, '');
  const photoURL = truncateStr(user.photoURL || '', 500, '');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const data = snap.data();
      const updates = {};
      if (data.displayName !== displayName) updates.displayName = displayName;
      if (photoURL && data.photoURL !== photoURL) updates.photoURL = photoURL;
      if (Object.keys(updates).length > 0) {
        updates.updatedAt = serverTimestamp();
        await updateDoc(ref, updates);
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ==================== /savedProfiles/{profileId} ==================== */
export async function listSavedProfiles(uid) {
  if (!db || !uid) return [];
  const path = 'savedProfiles';
  try {
    const q = query(collection(db, 'savedProfiles'), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data(), _updatedMs: toMillis(d.data().updatedAt) }))
      .sort((a, b) => b._updatedMs - a._updatedMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveLinkedInProfileDoc(user, input, existingId = null) {
  if (!db || !user?.uid) throw new Error('Inicia sesión con Google para guardar en la nube.');

  const docId = existingId || generateSafeId('prof');
  const path = `savedProfiles/${docId}`;
  const ref = doc(db, 'savedProfiles', docId);

  const profileData = stripUndefinedDeep(input.profileData || {});
  const primaryRole = truncateStr(input.primaryRole || profileData.primaryRole, 120, 'Profesional');
  const namePart = truncateStr(profileData.name, 80, 'Perfil LinkedIn');
  const title = truncateStr(input.title || `${namePart} · ${primaryRole}`, 160, 'Perfil LinkedIn 2026');
  const sourceName = truncateStr(input.sourceName, 180, 'Perfil IA');
  const tone = ['modern', 'executive', 'technical'].includes(input.tone) ? input.tone : 'modern';
  const lang = input.lang === 'en' ? 'en' : 'es';
  const mode = input.mode === 'original' ? 'original' : 'optimized';
  const headlineKey = ['seoImpact', 'specialist', 'executive'].includes(input.headlineKey)
    ? input.headlineKey
    : 'seoImpact';
  const totalScore = Math.max(0, Math.min(100, Math.round(Number(input.totalScore ?? profileData.audit?.totalScore) || 0)));

  const mutablePayload = {
    title,
    primaryRole,
    tone,
    lang,
    mode,
    headlineKey,
    customHeadline: truncateStr(input.customHeadline || '', 240, ''),
    customAbout: truncateStr(input.customAbout || '', 2800, ''),
    openToWork: Boolean(input.openToWork),
    pipelineStage: truncateStr(input.pipelineStage, 60, 'Sin revisar'),
    totalScore,
    jobDescription: truncateStr(input.jobDescription || '', 4000, ''),
    profileData,
    recruiterNotes: sanitizeRecruiterNotes(input.recruiterNotes),
    updatedAt: serverTimestamp()
  };

  if (input.calibratedScreening && typeof input.calibratedScreening === 'object') {
    mutablePayload.calibratedScreening = stripUndefinedDeep(input.calibratedScreening);
  }
  if (input.references && typeof input.references === 'object') {
    mutablePayload.references = stripUndefinedDeep(input.references);
  }
  if (input.documentsSummary && typeof input.documentsSummary === 'object') {
    mutablePayload.documentsSummary = stripUndefinedDeep(input.documentsSummary);
  }

  try {
    if (existingId) {
      await updateDoc(ref, mutablePayload);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        sourceName,
        ...mutablePayload,
        createdAt: serverTimestamp()
      });
    }
    return docId;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    return null;
  }
}

export async function updateSavedProfileRecruiter(docId, { pipelineStage, recruiterNotes }) {
  if (!db || !docId) return;
  const path = `savedProfiles/${docId}`;
  try {
    await updateDoc(doc(db, 'savedProfiles', docId), {
      pipelineStage: truncateStr(pipelineStage, 60, 'Sin revisar'),
      recruiterNotes: sanitizeRecruiterNotes(recruiterNotes),
      updatedAt: serverTimestamp()
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateSavedProfileReferences(docId, { references, documentsSummary }) {
  if (!db || !docId) return;
  const path = `savedProfiles/${docId}`;
  const updates = { updatedAt: serverTimestamp() };
  if (references && typeof references === 'object') {
    updates.references = stripUndefinedDeep(references);
  }
  if (documentsSummary && typeof documentsSummary === 'object') {
    updates.documentsSummary = stripUndefinedDeep(documentsSummary);
  }
  if (Object.keys(updates).length <= 1) return;
  try {
    await updateDoc(doc(db, 'savedProfiles', docId), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSavedProfileDoc(docId) {
  if (!db || !docId) return;
  const path = `savedProfiles/${docId}`;
  try {
    await deleteDoc(doc(db, 'savedProfiles', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ==================== /documentAnalyses/{analysisId} ==================== */
export async function listSavedDocumentAnalyses(uid) {
  if (!db || !uid) return [];
  const path = 'documentAnalyses';
  try {
    const q = query(collection(db, 'documentAnalyses'), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data(), _updatedMs: toMillis(d.data().updatedAt) }))
      .sort((a, b) => b._updatedMs - a._updatedMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveDocumentAnalysisDoc(user, input, existingId = null) {
  if (!db || !user?.uid) throw new Error('Inicia sesión con Google para guardar en la nube.');

  const docId = existingId || generateSafeId('doc');
  const path = `documentAnalyses/${docId}`;
  const ref = doc(db, 'documentAnalyses', docId);

  const fileNames = (Array.isArray(input.fileNames) ? input.fileNames : [])
    .map((f) => truncateStr(f, 180, ''))
    .filter(Boolean)
    .slice(0, 12);
  if (!fileNames.length) fileNames.push('Documento analizado');

  const defaultTitle =
    fileNames.length === 1
      ? fileNames[0]
      : `${fileNames.length} documentos (${fileNames.slice(0, 2).join(', ')})`;

  const mutablePayload = {
    title: truncateStr(input.title || defaultTitle, 180, 'Análisis de documentos'),
    fileNames,
    lang: input.lang === 'en' ? 'en' : 'es',
    overallSummary: truncateStr(input.overallSummary || input.analysisData?.overallSummary, 3000, ''),
    analysisData: stripUndefinedDeep(input.analysisData || {}),
    qaHistory: sanitizeQaHistory(input.qaHistory),
    updatedAt: serverTimestamp()
  };

  if (input.references && typeof input.references === 'object') {
    mutablePayload.references = stripUndefinedDeep(input.references);
  }

  try {
    if (existingId) {
      await updateDoc(ref, mutablePayload);
    } else {
      await setDoc(ref, {
        ownerId: user.uid,
        ...mutablePayload,
        createdAt: serverTimestamp()
      });
    }
    return docId;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
    return null;
  }
}

export async function updateDocumentAnalysisQaOrRefs(docId, { qaHistory, references }) {
  if (!db || !docId) return;
  const path = `documentAnalyses/${docId}`;
  const updates = { updatedAt: serverTimestamp() };
  if (Array.isArray(qaHistory)) {
    updates.qaHistory = sanitizeQaHistory(qaHistory);
  }
  if (references && typeof references === 'object') {
    updates.references = stripUndefinedDeep(references);
  }
  if (Object.keys(updates).length <= 1) return;
  try {
    await updateDoc(doc(db, 'documentAnalyses', docId), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteSavedDocumentAnalysisDoc(docId) {
  if (!db || !docId) return;
  const path = `documentAnalyses/${docId}`;
  try {
    await deleteDoc(doc(db, 'documentAnalyses', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
