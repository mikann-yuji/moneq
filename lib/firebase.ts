import { getApp, getApps, initializeApp } from 'firebase/app';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';
import { connectAuthEmulator, getAuth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID
};

const emulate = process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_SHARING_EMULATOR === '1';
if (emulate) Object.assign(firebaseConfig, {projectId:'demo-annual',apiKey:'demo-only',authDomain:'demo-annual.firebaseapp.com'});
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firestore = getFirestore(app);
export const auth = getAuth(app);
export const sharingFunctions = getFunctions(app);
if (emulate && typeof window !== 'undefined' && !auth.emulatorConfig) {
  connectAuthEmulator(auth,'http://127.0.0.1:9410');
  connectFirestoreEmulator(firestore,'127.0.0.1',8416);
  connectFunctionsEmulator(sharingFunctions,'127.0.0.1',5410);
}
