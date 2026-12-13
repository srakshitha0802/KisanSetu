import { getApps, initializeApp } from 'firebase/app';
import { browserLocalPersistence, getAuth, setPersistence } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import defaultFirebaseConfig from '../firebase-applet-config.json';

const env = import.meta.env;

const resolvedFirebaseConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY as string | undefined)?.trim() || defaultFirebaseConfig.apiKey,
  authDomain:
    (env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim() || defaultFirebaseConfig.authDomain,
  projectId:
    (env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim() || defaultFirebaseConfig.projectId,
  storageBucket:
    (env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim() ||
    defaultFirebaseConfig.storageBucket,
  messagingSenderId:
    (env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim() ||
    defaultFirebaseConfig.messagingSenderId,
  appId: (env.VITE_FIREBASE_APP_ID as string | undefined)?.trim() || defaultFirebaseConfig.appId,
};

const firestoreDatabaseId =
  (env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() ||
  defaultFirebaseConfig.firestoreDatabaseId;

const app = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedFirebaseConfig);
export const db = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
export const auth = getAuth(app);

// Explicitly persist Firebase Auth sessions in local storage across reloads and external Vercel deployments
export const authPersistenceReady: Promise<void> = setPersistence(
  auth,
  browserLocalPersistence
).catch(() => {
  // Fallback safely in restricted private-browsing contexts where localStorage persistence is blocked
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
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
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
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
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();
