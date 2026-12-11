import {auth,db} from './firebase-config.js';
import {collection,doc,setDoc,serverTimestamp,getDocFromServer,getDocsFromServer,query,orderBy,limit,startAfter} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
const $=id=>document.getElementById(id);
const registros=collection(db,'diagnosticos');
const save=$('guardarDiagnostico'),status=$('estadoGuardado');
let actual=null,guardando=false;
const controles=['btnAnalizar','btnInspeccion','btnLimpiar','modeTemprana','modeActual','imagenArchivo','cultivoId','sectorId','etapa','organo'];
document.addEventListener('mango:invalidar',()=>{actual=null;save.disabled=true;save.textContent='Guardar diagnóstico';status.textContent='Resultado aún no guardado.';});
document.addEventListener('mango:resultado',e=>{if(!auth.currentUser)return;actual={ref:doc(registros),uid:auth.currentUser.uid,data:e.detail,guardado:false,intentos:0};save.disabled=false;save.textContent='Guardar diagnóstico';status.textContent='Resultado aún no guardado.';});
function mensaje(e){return e?.code==='permission-denied'?'Permiso denegado. Comprueba las reglas de Firestore y el perfil de administrador.':e?.code==='unavailable'?'No hay conexión con Firestore. Revisa Internet.':(e?.message||'No se pudo completar la operación.');}
save.onclick=async()=>{
  const item=actual;if(!item||guardando||item.guardado||auth.currentUser?.uid!==item.uid)return;
  guardando=true;save.disabled=true;const estados=controles.map(id=>$(id).disabled);controles.forEach(id=>$(id).disabled=true);
  status.textContent='Guardando en Firestore… Mantén esta pestaña abierta y conectada.';
  try{
    // Un ID por resultado: un reintento no crea otro diagnóstico.
    let existente=false;
    if(item.intentos>0){const snap=await getDocFromServer(item.ref);existente=snap.exists()&&snap.data().usuarioUid===item.uid;}
    item.intentos++;
    if(!existente)await setDoc(item.ref,{...item.data,usuarioUid:item.uid,fecha:serverTimestamp()});
    item.guardado=true;
    if(actual===item){save.textContent='Guardado';status.textContent='Guardado correctamente. ID: '+item.ref.id;}
  }catch(e){if(actual===item){status.textContent='No se confirmó el guardado. '+mensaje(e)+' Puedes reintentar sin duplicar el registro.';save.textContent='Reintentar guardado';}}
  finally{guardando=false;controles.forEach((id,i)=>$(id).disabled=estados[i]);save.disabled=!actual||actual.guardado;}
};
let pagina=0,cursores=[null],ultimo=null,haySiguiente=false,cargando=false,secuencia=0;
const n=50;
const tipo=d=>d.modo==='temprana'?'Inspección temprana':'Diagnóstico general';
const fecha=d=>d.fecha?.toDate?d.fecha.toDate().toLocaleString('es-PE',{timeZone:'America/Lima'}):'Sin fecha';
const conf=d=>typeof d.confianza==='number'?d.confianza.toFixed(2)+' %':'No evaluada';
function detalle(snap){const d=snap.data(), campos=[['ID',snap.id],['Fecha (Perú)',fecha(d)],['Cultivo',d.cultivo],['ID cultivo',d.cultivoId||'Registro anterior'],['ID sector',d.sectorId||'Sin sector'],['Tipo',tipo(d)],['Etapa',d.etapa||'No aplica'],['Órgano',d.organo||'No aplica'],['Resultado',d.resultado],['Confianza',conf(d)],['Riesgo orientativo',d.riesgo],['Procesamiento',typeof d.tiempoSegundos==='number'?d.tiempoSegundos.toFixed(3)+' s':'No aplica'],['Probabilidades',Array.isArray(d.probabilidades)?d.probabilidades.map(p=>`${p.clase}: ${Number(p.porcentaje).toFixed(2)} %`).join('\n'):'No evaluadas'],['Recomendación',d.recomendacion],['Usuario UID',d.usuarioUid]];
  $('datosHistorial').replaceChildren(...campos.flatMap(([k,v])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=k;dd.textContent=String(v??'—');return[dt,dd];}));$('detalleHistorial').hidden=false;$('detalleHistorial').focus();}
function botones(){ $('anteriorHistorial').disabled=cargando||pagina===0;$('siguienteHistorial').disabled=cargando||!haySiguiente;$('recargarHistorial').disabled=cargando;$('paginaHistorial').textContent='Página '+(pagina+1); }
async function cargar(destino=0){
  if(cargando||!auth.currentUser)return;const turno=++secuencia,uid=auth.currentUser.uid;cargando=true;botones();$('estadoHistorial').textContent='Consultando Firestore…';$('detalleHistorial').hidden=true;$('filasHistorial').replaceChildren();
  try{const cursor=cursores[destino];const q=query(registros,orderBy('fecha','desc'),...(cursor?[startAfter(cursor)]:[]),limit(n+1));const snap=await getDocsFromServer(q);if(turno!==secuencia||auth.currentUser?.uid!==uid)return;pagina=destino;const docs=snap.docs.slice(0,n);ultimo=docs.at(-1)||null;haySiguiente=snap.size>n;if(haySiguiente)cursores[pagina+1]=ultimo;
    for(const item of docs){const d=item.data(),tr=document.createElement('tr');for(const v of [fecha(d),d.cultivo,tipo(d),d.resultado,conf(d)]){const td=document.createElement('td');td.textContent=String(v??'—');tr.append(td);}const td=document.createElement('td'),b=document.createElement('button');b.type='button';b.className='btn btn-secondary';b.textContent='Ver';b.onclick=()=>detalle(item);td.append(b);tr.append(td);$('filasHistorial').append(tr);}
    $('estadoHistorial').textContent=docs.length?`${docs.length} registro(s) en esta página.`:'No hay registros guardados en esta página.';
  }catch(e){if(turno===secuencia){haySiguiente=false;$('estadoHistorial').textContent='No se pudo consultar el historial. '+mensaje(e);}}
  finally{cargando=false;botones();}
}
function cerrarMenu(){$('menuLateral').classList.remove('mobile-open');$('menuBtn').setAttribute('aria-expanded','false');}
function vista(hist){$("vistaCultivos").hidden=true;$("navCultivos").classList.remove("active");$("navCultivos").removeAttribute("aria-current");$('vistaDiagnostico').hidden=hist;$('vistaHistorial').hidden=!hist;$('navDiagnostico').classList.toggle('active',!hist);$('navHistorial').classList.toggle('active',hist);for(const [id,on] of [['navDiagnostico',!hist],['navHistorial',hist]]){if(on)$(id).setAttribute('aria-current','page');else $(id).removeAttribute('aria-current');}$('tituloModulo').textContent=hist?'Historial de diagnósticos':'Diagnóstico de Plagas mediante IA';$('subtituloModulo').textContent=hist?'Consulta de resultados guardados en Firestore.':'Inspección temprana por etapa del cultivo y diagnóstico IA actual.';cerrarMenu();window.scrollTo(0,0);if(hist&&!cargando){cursores=[null];cargar(0);}}
for(const a of document.querySelectorAll('[data-historial]'))a.addEventListener('click',e=>{e.preventDefault();vista(true);});
for(const id of ['navDiagnostico','volverDiagnostico'])$(id).addEventListener('click',e=>{e.preventDefault();vista(false);});
$('recargarHistorial').onclick=()=>{cursores=[null];cargar(0);};$('anteriorHistorial').onclick=()=>{if(pagina>0)cargar(pagina-1);};$('siguienteHistorial').onclick=()=>{if(haySiguiente)cargar(pagina+1);};$('cerrarDetalle').onclick=()=>{$('detalleHistorial').hidden=true;};
