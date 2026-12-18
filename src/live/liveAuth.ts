import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import app from '../config/firebase';

const auth = getAuth(app);

// Resolves with the current user, signing in anonymously the first time.
// The anonymous id is kept by the browser, so the same person stays the owner.
export const ensureUser = (): Promise<User> =>
  new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      if (user) {
        resolve(user);
        return;
      }
      signInAnonymously(auth).then((cred) => resolve(cred.user), reject);
    }, reject);
  });
