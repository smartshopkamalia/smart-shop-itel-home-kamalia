import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import {
  CACHE_SIZE_UNLIMITED,
  Firestore,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  onSnapshotsInSync,
  persistentLocalCache,
  persistentMultipleTabManager,
  waitForPendingWrites
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

let persistenceMode: 'persistent-multi-tab' | 'memory-fallback' = 'persistent-multi-tab';

function createFirestoreInstance(): Firestore {
  const networkSettings = {
    experimentalAutoDetectLongPolling: true,
    ignoreUndefinedProperties: true
  };
  try {
    return initializeFirestore(
      app,
      {
        ...networkSettings,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
          cacheSizeBytes: CACHE_SIZE_UNLIMITED
        })
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    try {
      persistenceMode = 'memory-fallback';
      return initializeFirestore(
        app,
        {
          ...networkSettings,
          localCache: memoryLocalCache()
        },
        firebaseConfig.firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firebaseConfig.firestoreDatabaseId);
    }
  }
}

export const db = createFirestoreInstance();
export const firestorePersistenceEnabled = persistenceMode === 'persistent-multi-tab';
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write'
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email
        })) || []
    },
    operationType,
    path
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  throw new Error(serialized);
}

export function isOfflineFirestoreError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase();
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  return (
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document because the client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network')
  );
}

async function checkFirestoreEndpointConfigured(): Promise<boolean> {
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.apiKey ||
    !firebaseConfig.firestoreDatabaseId
  ) {
    return false;
  }
  try {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller
      ? window.setTimeout(() => controller.abort(), 4500)
      : null;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/test/connection`;
    const res = await fetch(url, {
      method: 'GET',
      signal: controller?.signal
    });
    if (timeoutId !== null) window.clearTimeout(timeoutId);
    // 200 or 403 proves the project + Firestore database ID exist and respond
    return res.status === 200 || res.status === 401 || res.status === 403;
  } catch {
    return false;
  }
}

export async function testConnection(): Promise<{ online: boolean; error?: string }> {
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.apiKey ||
    !firebaseConfig.firestoreDatabaseId
  ) {
    console.error('Please check your Firebase configuration.');
    return { online: false, error: 'Missing Firebase configuration' };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { online: false, error: 'Browser is offline' };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { online: true };
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { online: false, error: error.message };
      }
      const endpointHealthy = await checkFirestoreEndpointConfigured();
      if (!endpointHealthy) {
        console.error('Please check your Firebase configuration.');
      }
      return { online: false, error: error.message };
    }
    return { online: true };
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export { onAuthStateChanged, onSnapshotsInSync, waitForPendingWrites };
export type { User };
