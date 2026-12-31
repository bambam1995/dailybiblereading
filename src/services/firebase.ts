import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, initializeFirestore, type Firestore } from 'firebase/firestore';
import { isAndroidNativeApp } from './updater';

// Public Firebase Web SDK config for Selah: Daily Bible Tracker.
// Data access is protected strictly by owner-only Firestore Security Rules (firestore.rules).
const firebaseConfig = {
  apiKey: 'AIzaSyDKBonsuEk7gLb2JYj4_yV0BeaVi1QSl0I',
  authDomain: 'selah-bible-tracker.firebaseapp.com',
  projectId: 'selah-bible-tracker',
  storageBucket: 'selah-bible-tracker.firebasestorage.app',
  messagingSenderId: '1010591408436',
  appId: '1:1010591408436:web:2c59794bf63cbc82eac561',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let firebaseApp: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  try {
    firebaseApp = initializeApp(firebaseConfig);
    auth = getAuth(firebaseApp);
    try {
      db = initializeFirestore(
        firebaseApp,
        isAndroidNativeApp()
          ? { experimentalForceLongPolling: true, ignoreUndefinedProperties: true }
          : { experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true }
      );
    } catch {
      db = getFirestore(firebaseApp);
    }
  } catch (err) {
    console.error('Firebase initialization failed:', err);
  }
}

export { firebaseApp, auth, db };
