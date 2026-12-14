import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  initializeFirestore, 
  getFirestore, 
  memoryLocalCache,
  doc,
  getDocFromServer,
  Firestore 
} from "firebase/firestore";
import { getAuth } from "firebase/auth";

export const firebaseConfig = {
  apiKey: "AIzaSyCpd5LW_sIXI1zSqMdhYRT3ZE2bGaxSXI4",
  authDomain: "fregistry-id-system.firebaseapp.com",
  projectId: "fregistry-id-system",
  storageBucket: "fregistry-id-system.firebasestorage.app",
  messagingSenderId: "508405206781",
  appId: "1:508405206781:web:eddcd80043477257013894",
  measurementId: "G-RH806FH2HF"
};

// Proactively clear any previously corrupted Firestore SDK IndexedDB backing stores
// (App persistence uses FirearmsRegistryDB + /api/* server relay cleanly)
if (typeof window !== 'undefined' && window.indexedDB && typeof window.indexedDB.databases === 'function') {
  window.indexedDB.databases()
    .then((dbs) => {
      dbs.forEach((dbInfo) => {
        if (dbInfo.name && dbInfo.name.startsWith('firestore/')) {
          try {
            window.indexedDB.deleteDatabase(dbInfo.name);
          } catch {}
        }
      });
    })
    .catch(() => {});
}

// Initialize Firebase App safely
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with Long Polling + memoryLocalCache to prevent IndexedDB backing store
// key corruption / INTERNAL ASSERTION FAILED (ID: b815) inside iframes & multi-tab browsers.
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: memoryLocalCache(),
  });
} catch {
  firestoreInstance = getFirestore(app);
}

export const db: Firestore = firestoreInstance;
export const auth = getAuth(app);

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'system_config', 'branding'));
    return true;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('offline') || error.message.includes('unavailable'))) {
      console.warn('Firestore startup connectivity check: operating with local cache until backend is reachable.');
    }
    return false;
  }
}
