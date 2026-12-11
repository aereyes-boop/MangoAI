import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, setPersistence, browserSessionPersistence } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, doc, getDocFromServer } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDHn2MrzqBba1taMu5zmgaXDWHSHfBSKHQ',
  authDomain: 'mangoai-31798.firebaseapp.com',
  projectId: 'mangoai-31798',
  storageBucket: 'mangoai-31798.firebasestorage.app',
  messagingSenderId: '603915301604',
  appId: '1:603915301604:web:52f4dc9ce09766720372f1'
};
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const ready = setPersistence(auth, browserSessionPersistence);
export async function perfilAdministrador(user) {
  const snap = await getDocFromServer(doc(db, 'usuarios', user.uid));
  const perfil = snap.data();
  if (!snap.exists() || perfil.activo !== true || perfil.rol !== 'ADMINISTRADOR') {
    throw new Error('perfil-no-autorizado');
  }
  return perfil;
}
