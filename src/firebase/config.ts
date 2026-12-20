import { initializeApp, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
} from 'firebase/firestore';

/**
 * Firebase Web App configuration for madrasa-3774-ledger (app: madrasa-ledger-web).
 */
export const firebaseConfig = {
  apiKey: "AIzaSyDFTbhqXj1iQtHTgryc7Ty9Yis1M4VjQ5M",
  authDomain: "madrasa-3774-ledger.firebaseapp.com",
  projectId: "madrasa-3774-ledger",
  storageBucket: "madrasa-3774-ledger.firebasestorage.app",
  messagingSenderId: "217600763507",
  appId: "1:217600763507:web:665bd03d682e81697c6c06",
  measurementId: "G-54DQFBBJY8",
};

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(app);

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
} catch {
  firestoreInstance = getFirestore(app);
}

export const db: Firestore = firestoreInstance;

/**
 * Provisions a new Firebase Auth Email/Password user using a temporary
 * secondary FirebaseApp instance so the active Admin session stays signed in.
 */
export async function provisionStaffAuthAccount(
  email: string,
  password: string
): Promise<{ uid: string; email: string }> {
  const secondaryApp = initializeApp(
    firebaseConfig,
    `staff_provision_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      email.trim(),
      password
    );
    const createdEmail = credential.user.email || email.trim();
    const createdUid = credential.user.uid;
    await signOut(secondaryAuth);
    return { uid: createdUid, email: createdEmail };
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}
