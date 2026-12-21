import { initializeApp, deleteApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updatePassword,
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
 * If `allowExisting` is true and the email already exists in Firebase Auth:
 * - If `currentPassword` is provided and differs from `password`, verifies
 *   `currentPassword` and directly updates that user's password.
 * - Otherwise verifies `password` on the secondary instance to retrieve UID.
 */
export async function provisionStaffAuthAccount(
  email: string,
  password: string,
  options: { allowExisting?: boolean; currentPassword?: string } = {}
): Promise<{ uid: string; email: string; passwordUpdated?: boolean }> {
  const cleanEmail = email.trim();
  const secondaryApp = initializeApp(
    firebaseConfig,
    `staff_provision_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
  );
  const secondaryAuth = getAuth(secondaryApp);

  try {
    let credential;
    let passwordUpdated = false;
    try {
      credential = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, password);
    } catch (createErr: any) {
      if (options.allowExisting && createErr?.code === 'auth/email-already-in-use') {
        const loginPass = options.currentPassword?.trim()
          ? options.currentPassword
          : password;
        try {
          credential = await signInWithEmailAndPassword(secondaryAuth, cleanEmail, loginPass);
          if (options.currentPassword?.trim() && options.currentPassword !== password) {
            await updatePassword(credential.user, password);
            passwordUpdated = true;
          }
        } catch (signInErr: any) {
          if (
            signInErr?.code === 'auth/wrong-password' ||
            signInErr?.code === 'auth/invalid-credential'
          ) {
            const wrapped: any = new Error(
              options.currentPassword?.trim()
                ? 'Current password for this email did not match.'
                : 'This email already has a Firebase login. Enter its Current Password above to update its password, use Reset Password Email (check Spam), or use a new email (e.g. a Gmail +usthad alias).'
            );
            wrapped.code = 'auth/existing-email-wrong-password';
            throw wrapped;
          }
          throw signInErr;
        }
      } else {
        throw createErr;
      }
    }
    const createdEmail = credential.user.email || cleanEmail;
    const createdUid = credential.user.uid;
    await signOut(secondaryAuth);
    return { uid: createdUid, email: createdEmail, passwordUpdated };
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}
