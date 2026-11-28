import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  addDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();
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
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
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
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Permission denied or missing doc means the server responded online.
    return true;
  }
}

void testFirestoreConnection();

export async function signInWithGooglePopup(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  if (auth.currentUser) {
    await firebaseSignOut(auth);
  }
}

export interface CloudEnergyNote {
  id: string;
  uid: string;
  title: string;
  summary: string;
  category: 'bill_insight' | 'solar_plan' | 'voice_note' | 'media_studio' | 'map_place';
  createdAt?: Timestamp | null;
}

export interface CloudGameScore {
  id: string;
  uid: string;
  playerName: string;
  score: number;
  waveReached: number;
  unitsSavedKwh: number;
  createdAt?: Timestamp | null;
}

export interface CloudMediaCreation {
  id: string;
  uid: string;
  mediaType: 'image' | 'video' | 'music' | 'transcript';
  prompt: string;
  model: string;
  createdAt?: Timestamp | null;
}

export async function syncUserCloudProfile(params: {
  state?: string;
  city?: string;
  electricityProvider?: string;
  preferredLanguage?: 'en' | 'hi';
  displayName?: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.email) return;

  const userPath = `users/${fbUser.uid}`;
  const ref = doc(db, 'users', fbUser.uid);

  try {
    const existing = await getDoc(ref);
    const displayName = (params.displayName || fbUser.displayName || fbUser.email.split('@')[0] || 'User').slice(0, 100);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid: fbUser.uid,
        email: fbUser.email,
        displayName,
        role: 'user',
        state: (params.state || 'Maharashtra').slice(0, 80),
        city: (params.city || 'Pune').slice(0, 80),
        electricityProvider: (params.electricityProvider || '').slice(0, 80),
        preferredLanguage: params.preferredLanguage || 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = existing.data();
      await setDoc(ref, {
        uid: data.uid,
        email: fbUser.email,
        displayName,
        role: data.role || 'user',
        state: (params.state ?? data.state ?? 'Maharashtra').slice(0, 80),
        city: (params.city ?? data.city ?? 'Pune').slice(0, 80),
        electricityProvider: (params.electricityProvider ?? data.electricityProvider ?? '').slice(0, 80),
        preferredLanguage: params.preferredLanguage || data.preferredLanguage || 'en',
        createdAt: data.createdAt,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function saveEnergyNoteToCloud(params: {
  title: string;
  summary: string;
  category: CloudEnergyNote['category'];
}): Promise<string | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;

  const colPath = `users/${fbUser.uid}/energyNotes`;
  try {
    const docRef = await addDoc(collection(db, 'users', fbUser.uid, 'energyNotes'), {
      uid: fbUser.uid,
      title: params.title.trim().slice(0, 160),
      summary: params.summary.trim().slice(0, 2000),
      category: params.category,
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function listEnergyNotesFromCloud(): Promise<CloudEnergyNote[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];

  const colPath = `users/${fbUser.uid}/energyNotes`;
  try {
    const q = query(
      collection(db, 'users', fbUser.uid, 'energyNotes'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CloudEnergyNote, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function deleteEnergyNoteFromCloud(noteId: string): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser) return;
  const path = `users/${fbUser.uid}/energyNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', fbUser.uid, 'energyNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveGameHighScoreToCloud(params: {
  playerName: string;
  score: number;
  waveReached: number;
  unitsSavedKwh: number;
}): Promise<string | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;

  const colPath = `users/${fbUser.uid}/gameScores`;
  try {
    const docRef = await addDoc(collection(db, 'users', fbUser.uid, 'gameScores'), {
      uid: fbUser.uid,
      playerName: params.playerName.trim().slice(0, 80) || 'Player',
      score: Math.max(0, Math.min(1000000, Math.round(params.score))),
      waveReached: Math.max(1, Math.min(100, Math.round(params.waveReached))),
      unitsSavedKwh: Math.max(0, Math.min(100000, Math.round(params.unitsSavedKwh * 10) / 10)),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function listGameHighScoresFromCloud(): Promise<CloudGameScore[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];

  const colPath = `users/${fbUser.uid}/gameScores`;
  try {
    const q = query(
      collection(db, 'users', fbUser.uid, 'gameScores'),
      orderBy('score', 'desc'),
      limit(10)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CloudGameScore, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveMediaCreationToCloud(params: {
  mediaType: CloudMediaCreation['mediaType'];
  prompt: string;
  model: string;
}): Promise<string | null> {
  const fbUser = auth.currentUser;
  if (!fbUser) return null;

  const colPath = `users/${fbUser.uid}/mediaCreations`;
  try {
    const docRef = await addDoc(collection(db, 'users', fbUser.uid, 'mediaCreations'), {
      uid: fbUser.uid,
      mediaType: params.mediaType,
      prompt: params.prompt.trim().slice(0, 1000) || 'Untitled',
      model: params.model.trim().slice(0, 80),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function listMediaCreationsFromCloud(): Promise<CloudMediaCreation[]> {
  const fbUser = auth.currentUser;
  if (!fbUser) return [];

  const colPath = `users/${fbUser.uid}/mediaCreations`;
  try {
    const q = query(
      collection(db, 'users', fbUser.uid, 'mediaCreations'),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CloudMediaCreation, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export interface CloudUserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: 'user' | 'admin';
  state?: string;
  city?: string;
  electricityProvider?: string;
  preferredLanguage?: 'en' | 'hi';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AdminCloudUserVault {
  profile: CloudUserProfile;
  energyNotes: CloudEnergyNote[];
  gameScores: CloudGameScore[];
  mediaCreations: CloudMediaCreation[];
}

export async function listAllCloudUsersForAdmin(): Promise<CloudUserProfile[]> {
  if (!auth.currentUser) return [];
  const colPath = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      uid: d.id,
      ...(d.data() as Omit<CloudUserProfile, 'uid'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchCloudUserVaultForAdmin(targetUid: string): Promise<AdminCloudUserVault | null> {
  if (!auth.currentUser || !targetUid) return null;
  const userPath = `users/${targetUid}`;
  try {
    const userSnap = await getDoc(doc(db, 'users', targetUid));
    if (!userSnap.exists()) return null;

    const [notesSnap, scoresSnap, mediaSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', targetUid, 'energyNotes'), orderBy('createdAt', 'desc'), limit(50))),
      getDocs(query(collection(db, 'users', targetUid, 'gameScores'), orderBy('score', 'desc'), limit(25))),
      getDocs(query(collection(db, 'users', targetUid, 'mediaCreations'), orderBy('createdAt', 'desc'), limit(50))),
    ]);

    return {
      profile: {
        uid: userSnap.id,
        ...(userSnap.data() as Omit<CloudUserProfile, 'uid'>),
      },
      energyNotes: notesSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudEnergyNote, 'id'>),
      })),
      gameScores: scoresSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudGameScore, 'id'>),
      })),
      mediaCreations: mediaSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CloudMediaCreation, 'id'>),
      })),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }
}

