import {
 auth,db,perfilAdministrador
} from './firebase-config.js';

import {
 sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const $=id=>document.getElementById(id);

const vista=document.createElement('section');
vista.id='vistaAdministracion';
vista.className='main';
vista.hidden=true;

document.querySelector('main.content').append(vista);

const menus={};
let generacion=0;

function el(tag,text='',clase=''){
 const e=document.createElement(tag);
 e.textContent=text;
 if(clase)e.className=clase;
 return e;
}

function boton(text,fn){
 const b=el('button',text,'btn btn-secondary');
 b.type='button';
 b.onclick=fn;
 return b;
}

function panel(titulo){
 const p=el('section','','panel analitica-panel');
 p.append(el('h2',titulo));
 vista.append(p);
 return p;
}

function fila(p,nombre,valor){
 const r=el('div','','admin-fila');
 r.append(
  el('span',nombre),
  el('strong',String(valor??'Sin datos'))
 );
 p.append(r);
}

function enlace(p,text,url){
 const a=el('a',text,'admin-enlace');
 a.href=url;
 a.target='_blank';
 a.rel='noopener noreferrer';
 p.append(a);
}

function preferencias(){
 try{
  return JSON.parse(
   localStorage.getItem('mangoPreferencias')||'{}'
  )||{};
 }catch{
  return {};
 }
}

function aplicarPreferencias(){
 const pref=preferencias();
 document.body.classList.toggle(
  'mango-compacto',pref.compacto===true
 );
}

aplicarPreferencias();

async function usuarios(g){
 const user=auth.currentUser;
 const perfil=await perfilAdministrador(user);

 if(g!==generacion)return;

 const p=panel('Mi perfil de usuario');

 fila(p,'Nombre completo',perfil.nombre);
 fila(p,'Correo electronico',user.email);
 fila(p,'Rol asignado',perfil.rol);
 fila(p,'Estado',perfil.activo?'Activo':'Inactivo');
 fila(p,'Identificador Firebase',user.uid);

 const seguridad=panel('Seguridad de la cuenta');
 const estado=el('p');
 estado.setAttribute('role','status');

 const cambiar=boton('Restablecer mi contraseña',async()=>{
  if(!auth.currentUser)return;

  if(!confirm(
   'Enviar un enlace de recuperacion a tu correo?'
  ))return;

  cambiar.disabled=true;

  try{
   auth.languageCode='es';
   await sendPasswordResetEmail(
    auth,auth.currentUser.email
   );
   estado.textContent='Solicitud enviada. Revisa tu correo.';
  }catch(e){
   estado.textContent='No se pudo enviar: '+e.message;
  }finally{
   cambiar.disabled=false;
  }
 });

 seguridad.append(cambiar,estado);

 const gestion=panel('Administracion de usuarios');

 gestion.append(el('p',
  'El acceso actual esta restringido al administrador. La creacion de cuentas y asignacion de perfiles se administra desde Firebase.'
 ));

 enlace(gestion,'Administrar cuentas de Authentication',
 'https://console.firebase.google.com/project/mangoai-31798/authentication/users');

 enlace(gestion,'Administrar perfiles de Firestore',
 'https://console.firebase.google.com/project/mangoai-31798/firestore');

 gestion.append(el('p',
  'Los permisos efectivos se controlan mediante las reglas de seguridad. No se pueden cambiar roles desde esta pantalla.'
 ));
}

function configuracion(){
 const p=panel('Preferencias de visualizacion');

 const pref=preferencias();

 const label=el('label','','admin-preferencia');

 const compacto=document.createElement('input');
 compacto.type='checkbox';
 compacto.checked=pref.compacto===true;

 label.append(
  compacto,
  el('span','Activar visualizacion compacta')
 );

 const estado=el('p');
 estado.setAttribute('role','status');

 p.append(label,boton('Guardar preferencias',()=>{
  try{
   localStorage.setItem(
    'mangoPreferencias',
    JSON.stringify({compacto:compacto.checked})
   );

   aplicarPreferencias();

   estado.textContent='Preferencias guardadas en este navegador.';
  }catch(e){
   estado.textContent='No se pudieron guardar las preferencias.';
  }
 }),estado);

 const sistema=panel('Informacion del sistema');

 fila(sistema,'Aplicacion','MangoAI');
 fila(sistema,'Version','Web Nube - Fase 8');
 fila(sistema,'Base de datos','Cloud Firestore');
 fila(sistema,'Proyecto Firebase','mangoai-31798');
 fila(sistema,'Motor IA','ONNX Runtime Web');
 fila(sistema,'Modelo general','CNN MangoNet V2.1');
 fila(sistema,'Inspeccion temprana','Modelo experimental de hojas');
 fila(sistema,'Idioma','Español');
 fila(sistema,'Zona horaria','America/Lima');

 const conexion=panel('Estado de conexion');
 const resultado=el('p');

 const comprobar=boton('Comprobar Firebase',async()=>{
  comprobar.disabled=true;
  resultado.textContent='Comprobando...';

  try{
   await perfilAdministrador(auth.currentUser);
   resultado.textContent='Conexion y perfil de administrador verificados.';
  }catch(e){
   resultado.textContent='Error: '+e.message;
  }finally{
   comprobar.disabled=false;
  }
 });

 conexion.append(comprobar,resultado);
}

async function abrir(k){
 if(!auth.currentUser)return;

 const g=++generacion;

 document.dispatchEvent(
  new Event('mango:salirGestion')
 );

 for(const id of [
  'vistaDiagnostico','vistaHistorial',
  'vistaCultivos','vistaGestion',
  'vistaAnalitica'
 ]){
  if($(id))$(id).hidden=true;
 }

 document.querySelectorAll('.menu a').forEach(a=>{
  a.classList.remove('active');
  a.removeAttribute('aria-current');
 });

 menus[k].classList.add('active');
 menus[k].setAttribute('aria-current','page');

 const titulo=k==='usuarios'
 ?'Usuarios y roles':'Configuración';

 $('tituloModulo').textContent=titulo;
 $('subtituloModulo').textContent=
 'Administracion de MangoAI.';

 $('menuLateral').classList.remove('mobile-open');
 $('menuBtn').setAttribute('aria-expanded','false');

 vista.hidden=false;
 vista.replaceChildren();

 const hero=el('div','','diagnostico-hero');
 const info=el('div');

 info.append(
  el('div','MangoAI - Administracion','hero-eyebrow'),
  el('h2',titulo),
  el('p','Gestion de cuenta y preferencias del sistema.')
 );

 hero.append(info);
 vista.append(hero);

 window.scrollTo(0,0);

 try{
  if(k==='usuarios')await usuarios(g);
  else configuracion();
 }catch(e){
  if(g===generacion){
   vista.append(el('p',e.message));
  }
 }
}

for(const [k,nombre] of Object.entries({
 usuarios:'Usuarios y roles',
 configuracion:'Configuración'
})){
 const a=[...document.querySelectorAll('.menu a')]
 .find(x=>x.lastElementChild?.textContent.trim()===nombre);

 if(!a)throw Error('Menu no encontrado: '+nombre);

 a.removeAttribute('aria-disabled');
 a.removeAttribute('title');
 a.href='#'+k;
 menus[k]=a;

 a.onclick=e=>{
  e.preventDefault();
  abrir(k);
 };
}

document.addEventListener('click',e=>{
 const a=e.target.closest(
  '.menu a,[data-historial],#volverDiagnostico'
 );

 if(!a||Object.values(menus).includes(a))return;

 if(a.getAttribute('aria-disabled')==='true')return;

 generacion++;
 vista.hidden=true;

 for(const link of Object.values(menus)){
  link.classList.remove('active');
  link.removeAttribute('aria-current');
 }
},true);