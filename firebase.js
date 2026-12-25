/* ล็อกอินและฐานข้อมูล (Firebase Authentication + Cloud Firestore) */
import { firebaseConfig } from './config.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-app.js';
import {
  initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, sendPasswordResetEmail, sendEmailVerification, updateProfile,
  reauthenticateWithCredential, EmailAuthProvider, deleteUser
} from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-auth.js';
import { getFirestore, collection, doc, getDocFromServer, getDocsFromServer, writeBatch } from 'https://www.gstatic.com/firebasejs/12.0.0/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
auth.languageCode = 'th';
const db = getFirestore(app);

const MESSAGES = {
  'auth/invalid-credential': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'auth/wrong-password': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'auth/user-not-found': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  'auth/email-already-in-use': 'อีเมลนี้สมัครไว้แล้ว ให้เข้าสู่ระบบหรือกดลืมรหัสผ่าน',
  'auth/invalid-email': 'รูปแบบอีเมลไม่ถูกต้อง',
  'auth/weak-password': 'รหัสผ่านเดาง่ายเกินไป',
  'auth/password-does-not-meet-requirements': 'รหัสผ่านยังไม่ตรงตามเงื่อนไข',
  'auth/too-many-requests': 'ลองผิดหลายครั้ง รอสักครู่แล้วลองใหม่',
  'auth/network-request-failed': 'ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง',
  'auth/user-disabled': 'บัญชีนี้ถูกระงับ ติดต่อผู้ดูแล',
  'permission-denied': 'ไม่มีสิทธิ์เข้าถึงข้อมูลนี้ ลองออกจากระบบแล้วเข้าใหม่',
  'unavailable': 'ต่อฐานข้อมูลไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่',
  'resource-exhausted': 'ระบบใช้งานเต็มโควตาวันนี้ ลองใหม่พรุ่งนี้'
};
const thai = p => p.catch(e => { throw Error(MESSAGES[e?.code] || 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง (' + (e?.code || e?.message || 'ไม่ทราบสาเหตุ') + ')'); });
const limit = (p, message) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(Error(message)), 20000); })]).finally(() => clearTimeout(t)); };

export const account = {
  onUser: fn => onAuthStateChanged(auth, fn),
  current: () => auth.currentUser,
  signUp: (name, email, password) => thai((async () => {
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(user, { displayName: name }).catch(() => {});
    sendEmailVerification(user).catch(() => {});
    return user;
  })()),
  signIn: (email, password) => thai(signInWithEmailAndPassword(auth, email, password)),
  signOut: () => thai(signOut(auth)),
  reset: email => thai(sendPasswordResetEmail(auth, email)),
  verify: password => thai(reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(auth.currentUser.email, password))),
  remove: () => thai(deleteUser(auth.currentUser))
};

export function firestoreDriver(uid) {
  const root = doc(db, 'users', uid);
  const ref = (col, id) => (col ? doc(collection(root, col), id) : root);
  return {
    read: () => thai(limit((async () => {
      const [profile, periods, trades] = await Promise.all([getDocFromServer(root), getDocsFromServer(collection(root, 'periods')), getDocsFromServer(collection(root, 'trades'))]);
      const list = s => s.docs.map(d => [d.id, d.data()]);
      return { profile: profile.exists() ? profile.data() : null, periods: list(periods), trades: list(trades) };
    })(), 'ต่อฐานข้อมูลนานเกินไป')),
    commit: ops => {
      if (navigator.onLine === false) return Promise.reject(Error('ออฟไลน์อยู่ ยังบันทึกไม่ได้'));
      return thai(limit((async () => {
        for (let i = 0; i < ops.length; i += 400) {
          const batch = writeBatch(db);
          for (const [op, col, id, data] of ops.slice(i, i + 400)) op === 'del' ? batch.delete(ref(col, id)) : batch.set(ref(col, id), data);
          await batch.commit();
        }
      })(), 'เน็ตช้า ยังไม่แน่ใจว่าบันทึกสำเร็จหรือไม่ กดรีเฟรชก่อนบันทึกซ้ำ'));
    }
  };
}
