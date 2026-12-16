import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  deleteUser,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  GenerationRecord,
  UserPlan,
  UserProfile,
  UserSettings,
  UserUsage,
} from '../types/voisax';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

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

export function subscribeAuth(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

export async function signInWithGoogle(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
}

export interface CloudUserDoc {
  profile: UserProfile;
  settings: Partial<UserSettings>;
  favorites: string[];
  usage: UserUsage;
}

export async function ensureUserDocument(
  user: User,
  defaultSettings: UserSettings,
  defaultUsage: UserUsage
): Promise<CloudUserDoc> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const d = snap.data() as {
        uid: string;
        displayName: string;
        email: string;
        photoURL: string;
        plan: UserPlan;
        favorites?: string[];
        settings?: Partial<UserSettings>;
        usage?: UserUsage;
        createdAt?: Timestamp;
      };
      return {
        profile: {
          uid: d.uid,
          displayName: (d.displayName || user.displayName || 'Voisax User').slice(0, 120),
          email: (d.email || user.email || '').slice(0, 200),
          photoURL: (d.photoURL || user.photoURL || '').slice(0, 500),
          plan: d.plan === 'pro' ? 'pro' : 'free',
          createdAt: d.createdAt ? d.createdAt.toMillis() : Date.now(),
        },
        settings: d.settings || {},
        favorites: Array.isArray(d.favorites) ? d.favorites : [],
        usage: d.usage || defaultUsage,
      };
    }

    const payload = {
      uid: user.uid,
      displayName: (user.displayName || 'Voisax User').slice(0, 120),
      email: (user.email || '').slice(0, 200),
      photoURL: (user.photoURL || '').slice(0, 500),
      plan: 'free' as UserPlan,
      favorites: [] as string[],
      settings: defaultSettings,
      usage: defaultUsage,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, payload);
    return {
      profile: {
        uid: payload.uid,
        displayName: payload.displayName,
        email: payload.email,
        photoURL: payload.photoURL,
        plan: 'free',
        createdAt: Date.now(),
      },
      settings: defaultSettings,
      favorites: [],
      usage: defaultUsage,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserCloudField(
  uid: string,
  patch: Partial<{
    settings: UserSettings;
    favorites: string[];
    usage: UserUsage;
    plan: UserPlan;
  }>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveGenerationToCloud(record: GenerationRecord): Promise<void> {
  const path = `generations/${record.id}`;
  try {
    const safeTitle = record.title.trim().slice(0, 160) || 'Voisax Audio';
    const safeText = record.text.slice(0, 8000) || 'Audio';
    await setDoc(doc(db, 'generations', record.id), {
      id: record.id,
      uid: record.uid,
      title: safeTitle,
      type: record.type,
      text: safeText,
      voiceIds: record.voiceIds.slice(0, 20),
      voiceNames: record.voiceNames.slice(0, 20),
      language: record.language.slice(0, 16),
      durationSec: Math.min(3600, Math.max(0, Number(record.durationSec) || 0)),
      format: record.format,
      waveform: record.waveform.slice(0, 64),
      favorite: Boolean(record.favorite),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGenerationInCloud(
  generationId: string,
  patch: { title?: string; favorite?: boolean }
): Promise<void> {
  const path = `generations/${generationId}`;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.title === 'string') {
      cleanPatch.title = patch.title.trim().slice(0, 160) || 'Voisax Audio';
    }
    if (typeof patch.favorite === 'boolean') {
      cleanPatch.favorite = patch.favorite;
    }
    await updateDoc(doc(db, 'generations', generationId), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGenerationInCloud(generationId: string): Promise<void> {
  const path = `generations/${generationId}`;
  try {
    await deleteDoc(doc(db, 'generations', generationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserGenerations(uid: string): Promise<GenerationRecord[]> {
  const path = 'generations';
  try {
    const q = query(
      collection(db, 'generations'),
      where('uid', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() as {
        id: string;
        uid: string;
        title: string;
        type: 'single' | 'duo' | 'batch';
        text: string;
        voiceIds: string[];
        voiceNames: string[];
        language: string;
        durationSec: number;
        format: 'mp3' | 'wav';
        waveform: number[];
        favorite: boolean;
        createdAt?: Timestamp;
      };
      return {
        id: d.id,
        uid: d.uid,
        title: d.title,
        type: d.type,
        text: d.text,
        voiceIds: d.voiceIds || [],
        voiceNames: d.voiceNames || [],
        language: d.language || 'ar',
        durationSec: d.durationSec || 0,
        format: d.format || 'wav',
        waveform: d.waveform || [],
        favorite: Boolean(d.favorite),
        createdAt: d.createdAt ? d.createdAt.toMillis() : Date.now(),
        params: {
          speed: 1,
          pitch: 'natural',
          intensity: 'medium',
          pauseMs: 250,
        },
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDraftToCloud(
  uid: string,
  studioText: string,
  duoInput: string
): Promise<void> {
  const path = `drafts/${uid}`;
  try {
    await setDoc(doc(db, 'drafts', uid), {
      uid,
      studioText: studioText.slice(0, 10000),
      duoInput: duoInput.slice(0, 5000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadDraftFromCloud(
  uid: string
): Promise<{ studioText: string; duoInput: string } | null> {
  const path = `drafts/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'drafts', uid));
    if (!snap.exists()) return null;
    const d = snap.data() as { studioText?: string; duoInput?: string };
    return {
      studioText: d.studioText || '',
      duoInput: d.duoInput || '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteAllUserAccountData(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const q = query(collection(db, 'generations'), where('uid', '==', uid), limit(100));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'drafts', uid));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();

    if (auth.currentUser && auth.currentUser.uid === uid) {
      await deleteUser(auth.currentUser);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
