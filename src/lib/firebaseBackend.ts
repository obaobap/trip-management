import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  collection,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  writeBatch,
  arrayUnion,
  query,
  where,
  getDocs,
  runTransaction,
  type Firestore,
} from 'firebase/firestore';
import type { Backend, Member, Photo, Plan, Spot, SpotInput } from './types';

const env = import.meta.env;
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

/** .env に Firebase の設定があれば Firebase モード、なければデモモード */
export const firebaseEnabled = Boolean(config.apiKey && config.projectId);

let app: FirebaseApp | null = null;
let auth: Auth;
let db: Firestore;

function fb() {
  if (!app) {
    app = initializeApp(config);
    auth = getAuth(app);
    db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  }
  return { auth, db };
}

export const MEMBER_COLORS = ['#2f5d8a', '#d0587e'];

export function watchAuth(cb: (u: User | null) => void) {
  const { auth } = fb();
  getRedirectResult(auth).catch(() => {});
  return onAuthStateChanged(auth, cb);
}

export async function signIn() {
  const { auth } = fb();
  const provider = new GoogleAuthProvider();
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    const code = (e as { code?: string }).code ?? '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
    } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
      throw e;
    }
  }
}

/** ログインユーザーのプロフィールを保存し、所属する旅帳IDを返す */
export async function ensureUser(user: User): Promise<string | null> {
  const { db } = fb();
  const ref = doc(db, 'users', user.uid);
  const snap = await getDoc(ref);
  const name = snap.data()?.name || user.displayName || 'ゲスト';
  await setDoc(ref, { name, photoURL: user.photoURL ?? null }, { merge: true });
  return (snap.data()?.bookId as string | undefined) ?? null;
}

export async function createBook(user: User, name: string): Promise<string> {
  const { db } = fb();
  const ref = doc(collection(db, 'tripbooks'));
  await setDoc(ref, { name, memberIds: [user.uid], createdAt: Date.now() });
  await setDoc(doc(db, 'users', user.uid), { bookId: ref.id }, { merge: true });
  return ref.id;
}

export async function joinBook(user: User, rawCode: string): Promise<string> {
  const { db } = fb();
  const code = rawCode.trim().toUpperCase();
  const inv = await getDoc(doc(db, 'invites', code));
  if (!inv.exists()) throw new Error('招待コードが見つかりません');
  const { bookId, expiresAt } = inv.data() as { bookId: string; expiresAt: number };
  if (expiresAt < Date.now()) throw new Error('招待コードの有効期限が切れています');
  try {
    await updateDoc(doc(db, 'tripbooks', bookId), { memberIds: arrayUnion(user.uid), joinCode: code });
  } catch {
    throw new Error('参加できませんでした（すでに2人そろっている可能性があります）');
  }
  await setDoc(doc(db, 'users', user.uid), { bookId }, { merge: true });
  return bookId;
}

export async function updateMyName(user: User, name: string) {
  const { db } = fb();
  await setDoc(doc(db, 'users', user.uid), { name }, { merge: true });
}

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function createFirebaseBackend(user: User, bookId: string): Backend {
  const { db, auth } = fb();
  const bookRef = doc(db, 'tripbooks', bookId);
  const spotsCol = collection(db, 'tripbooks', bookId, 'spots');
  const photosCol = collection(db, 'tripbooks', bookId, 'photos');
  const dataCol = collection(db, 'tripbooks', bookId, 'photoData');
  const plansCol = collection(db, 'tripbooks', bookId, 'plans');
  const me: Member = { id: user.uid, name: user.displayName ?? 'わたし', photoURL: user.photoURL, color: MEMBER_COLORS[0] };

  return {
    mode: 'firebase',
    me,
    subscribeBook: (cb) =>
      onSnapshot(bookRef, (s) => {
        const d = s.data();
        if (d) cb({ id: s.id, name: d.name, memberIds: d.memberIds });
      }),
    subscribeMembers(cb) {
      const userUnsubs = new Map<string, () => void>();
      const profiles = new Map<string, Member>();
      let order: string[] = [];
      const push = () => cb(order.filter((id) => profiles.has(id)).map((id) => profiles.get(id)!));
      const unBook = onSnapshot(bookRef, (s) => {
        order = (s.data()?.memberIds as string[]) ?? [];
        order.forEach((id, i) => {
          if (userUnsubs.has(id)) return;
          userUnsubs.set(
            id,
            onSnapshot(doc(db, 'users', id), (u) => {
              const d = u.data() ?? {};
              profiles.set(id, { id, name: d.name ?? 'メンバー', photoURL: d.photoURL ?? null, color: MEMBER_COLORS[i % 2] });
              push();
            }),
          );
        });
      });
      return () => {
        unBook();
        userUnsubs.forEach((u) => u());
      };
    },
    subscribeSpots: (cb) => onSnapshot(spotsCol, (qs) => cb(qs.docs.map((d) => ({ ...(d.data() as Spot), id: d.id })))),
    subscribePhotos: (cb) => onSnapshot(photosCol, (qs) => cb(qs.docs.map((d) => ({ ...(d.data() as Photo), id: d.id })))),
    async saveSpot(input: SpotInput) {
      const now = Date.now();
      const { id, ...rest } = input;
      if (id) {
        await updateDoc(doc(spotsCol, id), { ...rest, updatedAt: now });
        return id;
      }
      const ref = doc(spotsCol);
      await setDoc(ref, { ...rest, createdBy: user.uid, createdAt: now, updatedAt: now });
      return ref.id;
    },
    async patchSpot(id, patch) {
      await updateDoc(doc(spotsCol, id), { ...patch, updatedAt: Date.now() });
    },
    async deleteSpot(id) {
      const ps = await getDocs(query(photosCol, where('spotId', '==', id)));
      const batch = writeBatch(db);
      ps.docs.forEach((p) => {
        batch.delete(p.ref);
        batch.delete(doc(dataCol, p.id));
      });
      batch.delete(doc(spotsCol, id));
      await batch.commit();
    },
    async addPhoto(spotId, full, thumb) {
      const ref = doc(photosCol);
      const batch = writeBatch(db);
      batch.set(doc(dataCol, ref.id), { data: full, uid: user.uid });
      batch.set(ref, { spotId, uid: user.uid, thumb, createdAt: Date.now() });
      await batch.commit();
    },
    async deletePhoto(id) {
      const batch = writeBatch(db);
      batch.delete(doc(photosCol, id));
      batch.delete(doc(dataCol, id));
      await batch.commit();
    },
    async getPhotoData(id) {
      const s = await getDoc(doc(dataCol, id));
      return (s.data()?.data as string | undefined) ?? null;
    },
    subscribePlans: (cb) => onSnapshot(plansCol, (qs) => cb(qs.docs.map((d) => ({ ...(d.data() as Plan), id: d.id })))),
    async createPlan(input) {
      const ref = doc(plansCol);
      const now = Date.now();
      await setDoc(ref, { ...input, createdBy: user.uid, createdAt: now, updatedBy: user.uid, updatedAt: now });
      return ref.id;
    },
    async patchPlan(id, patch) {
      const ref = doc(plansCol, id);
      const stamp = () => ({ updatedBy: user.uid, updatedAt: Date.now() });
      const strip = (p: Partial<Plan>) => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { id: _omit, ...rest } = p;
        return rest;
      };
      if (typeof patch !== 'function') {
        await updateDoc(ref, { ...strip(patch), ...stamp() });
        return;
      }
      try {
        // サーバー上の最新内容に対して変更を適用（同時編集で相手の変更を消さない）
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) return;
          tx.update(ref, { ...strip(patch({ ...(snap.data() as Plan), id })), ...stamp() });
        });
      } catch {
        // オフライン時は端末内の最新内容に適用して保存（オンライン復帰後に同期）
        const snap = await getDoc(ref);
        if (snap.exists()) await updateDoc(ref, { ...strip(patch({ ...(snap.data() as Plan), id })), ...stamp() });
      }
    },
    async deletePlan(id) {
      await deleteDoc(doc(plansCol, id));
    },
    async renameBook(name) {
      await updateDoc(bookRef, { name });
    },
    async createInvite() {
      let code = '';
      for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      await setDoc(doc(db, 'invites', code), { bookId, createdBy: user.uid, expiresAt: Date.now() + 7 * 24 * 3600 * 1000 });
      return code;
    },
    async signOut() {
      await fbSignOut(auth);
    },
  };
}
