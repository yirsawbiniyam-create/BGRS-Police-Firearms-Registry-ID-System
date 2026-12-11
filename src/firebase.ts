import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  initializeFirestore, 
  getFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager,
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

// Initialize Firebase App safely
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with Long Polling (prevents WebChannel [code=unavailable] failures
// inside iframes, proxies, or restricted networks) and IndexedDB persistent local cache.
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    experimentalForceLongPolling: true,
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
} catch {
  try {
    // Fallback if IndexedDB or multi-tab BroadcastChannel is restricted (e.g. sandboxed iframe / private mode)
    firestoreInstance = initializeFirestore(app, {
      experimentalForceLongPolling: true,
      ignoreUndefinedProperties: true,
      localCache: memoryLocalCache()
    });
  } catch {
    firestoreInstance = getFirestore(app);
  }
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
