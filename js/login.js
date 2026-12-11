import { auth, ready, perfilAdministrador } from './firebase-config.js';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
const form = document.getElementById('loginForm');
const btn = document.getElementById('loginBtn');
const status = document.getElementById('loginStatus');
const email = document.getElementById('correoInput');
const pass = document.getElementById('passwordInput');
let busy = false;
function message(text, info=false) {status.hidden = !text; status.textContent=text; status.classList.toggle('info',info);}
function friendly(e) {
  if (e.code === 'permission-denied' || e.message === 'perfil-no-autorizado') return 'Tu cuenta no tiene un perfil de administrador activo en MangoAI.';
  if (e.code === 'auth/too-many-requests') return 'Demasiados intentos. Intenta más tarde.';
  if (e.code === 'auth/network-request-failed' || e.code === 'unavailable') return 'No hay conexión con Firebase. Revisa Internet e inténtalo nuevamente.';
  if (['auth/invalid-credential','auth/wrong-password','auth/user-not-found','auth/invalid-email'].includes(e.code)) return 'Correo o contraseña incorrectos.';
  if (e.code === 'auth/user-disabled') return 'La cuenta está deshabilitada.';
  return 'No fue posible iniciar sesión. Revisa la conexión y la configuración de Firebase.';
}
async function enter(user) {await perfilAdministrador(user); if(auth.currentUser?.uid !== user.uid) throw Error('sesion-cambio'); location.replace('index.html');}
form.addEventListener('submit', async e=>{
  e.preventDefault(); if(busy || btn.disabled) return; busy=true; btn.disabled=true; message('Verificando credenciales y permisos…',true);
  try {const result=await signInWithEmailAndPassword(auth,email.value.trim(),pass.value); pass.value=''; await enter(result.user);}
  catch(e){pass.value=''; try{await signOut(auth);}catch{} message(friendly(e)); btn.disabled=false;busy=false;}
});
try {
  await ready;
  const user=await new Promise((resolve,reject)=>{const stop=onAuthStateChanged(auth,u=>{stop();resolve(u);},reject);});
  if(user){try{await enter(user);}catch(e){try{await signOut(auth);}catch{} message(friendly(e));btn.disabled=false;}}
  else {message(''); btn.disabled=false;}
} catch(e){message(friendly(e));}
