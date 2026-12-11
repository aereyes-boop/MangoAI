import {auth,db} from './firebase-config.js';
import {
 collection,doc,setDoc,updateDoc,getDocsFromServer,
 getDocFromServer,query,orderBy,limit,serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
const ref=collection(db,'cultivos');
const form=$('formCultivos');
const fields={
 cNombre:'nombreCultivo',
 cDistrito:'distrito',
 cProvincia:'provincia',
 cArea:'areaHa',
 cArboles:'cantidadArboles',
 cRiesgo:'estadoRiesgo',
 cObservaciones:'observaciones'
};

let items=[],editing=null,pending=null,busy=false;
let loaded=false,page=0,truncated=false;
const size=10;
const norm=s=>String(s??'').trim().toLowerCase();
const error=e=>e.code==='permission-denied'
 ?'Permiso denegado. Comprueba las reglas de Firestore.'
 :(e.message||'Operacion no confirmada.');

function btn(text,fn){
 const b=document.createElement('button');
 b.type='button';
 b.className='btn btn-secondary';
 b.textContent=text;
 b.disabled=busy||!loaded;
 b.onclick=fn;
 return b;
}

function render(){
 const q=norm($('buscarCultivo').value);
 const estado=$('filtroActivo').value;
 const riesgo=$('filtroRiesgo').value;
 const distrito=$('filtroDistrito').value;
 const list=items.filter(d=>
 norm([d.nombreCultivo,d.distrito,d.provincia].join(' ')).includes(q)
 &&(!estado||String(d.activo)===estado)
 &&(!riesgo||d.estadoRiesgo===riesgo)
 &&(!distrito||d.distrito===distrito)
 );
 const active=list.filter(d=>d.activo===true);
 $('kpiCultivos').textContent=loaded?active.length:'-';
 $('kpiArea').textContent=loaded?active.reduce((a,d)=>a+Number(d.areaHa),0).toFixed(2):'-';
 $('kpiArboles').textContent=loaded?active.reduce((a,d)=>a+Number(d.cantidadArboles),0):'-';

 const pages=Math.max(1,Math.ceil(list.length/size));
 page=Math.max(0,Math.min(page,pages-1));
 $('filasCultivos').replaceChildren();
 for(const d of list.slice(page*size,(page+1)*size)){
  const tr=document.createElement('tr');
  for(const value of [
   d.nombreCultivo,d.distrito+' / '+d.provincia,
   d.areaHa,d.cantidadArboles,d.estadoRiesgo,
   d.activo?'Activo':'Desactivado'
  ]){
   const td=document.createElement('td');
   td.textContent=String(value);
   tr.append(td);
  }
  const td=document.createElement('td');
  td.append(btn('Editar',()=>openEditor(d)),
   btn(d.activo?'Desactivar':'Reactivar',()=>toggle(d)));
  tr.append(td);
  $('filasCultivos').append(tr);
 }
 $('paginaCultivos').textContent='Pagina '+(page+1)+' de '+pages;
 $('prevCultivos').disabled=busy||page===0;
 $('nextCultivos').disabled=busy||page+1>=pages;
 if(loaded&&!busy){
  $('estadoCultivos').textContent=list.length+' registro(s).'
   +(truncated?' Consulta limitada a 500 cultivos.':'');
 }
}

function lock(value){
 busy=value;
 for(const id of [...Object.keys(fields),'guardarCultivo',
 'cancelarCultivo','nuevoCultivo','recargarCultivos']){
  $(id).disabled=value;
 }
 render();
}

async function load(){
 if(busy||!auth.currentUser)return;
 lock(true);
 $('estadoCultivos').textContent='Consultando Firestore...';
 let fail='';
 try{
  const snap=await getDocsFromServer(
   query(ref,orderBy('fechaRegistro','desc'),limit(501))
  );
  truncated=snap.size>500;
  items=snap.docs.slice(0,500).map(d=>({...d.data(),id:d.id}));
  loaded=true;
  const sel=$('filtroDistrito'),old=sel.value;
  sel.replaceChildren(new Option('Todos',''));
  for(const d of [...new Set(items.map(x=>x.distrito))].sort()){
   sel.add(new Option(d,d));
  }
  if([...sel.options].some(o=>o.value===old))sel.value=old;
  page=0;
 }catch(e){
  loaded=false;
  items=[];
  fail=error(e);
 }finally{
  lock(false);
  if(fail)$('estadoCultivos').textContent=fail;
 }
}

function openEditor(d=null){
 if(busy)return;
 editing=d;
 pending=null;
 form.reset();
 $('tituloEditor').textContent=d?'Editar cultivo':'Registrar cultivo';
 if(d){
  for(const [id,key] of Object.entries(fields))$(id).value=d[key]??'';
 }
 $('estadoEditor').textContent='';
 $('editorCultivo').hidden=false;
 $('cNombre').focus();
}

function closeEditor(){
 if(busy)return;
 editing=null;
 pending=null;
 form.reset();
 $('editorCultivo').hidden=true;
}

form.onsubmit=async e=>{
 e.preventDefault();
 if(busy||!auth.currentUser)return;
 const uid=auth.currentUser.uid;
 const data={};
 for(const [id,key] of Object.entries(fields))data[key]=$(id).value.trim();
 data.areaHa=Number(data.areaHa);
 data.cantidadArboles=Number(data.cantidadArboles);

 if(!data.nombreCultivo||!data.distrito||!data.provincia
 ||!Number.isFinite(data.areaHa)||data.areaHa<=0
 ||!Number.isSafeInteger(data.cantidadArboles)||data.cantidadArboles<=0){
  $('estadoEditor').textContent='Completa los campos correctamente.';
  return;
 }
 if(items.some(d=>d.id!==editing?.id&&d.id!==pending?.id
 &&norm(d.nombreCultivo)===norm(data.nombreCultivo)
 &&norm(d.distrito)===norm(data.distrito))){
  $('estadoEditor').textContent='Ya existe este cultivo entre los registros consultados.';
  return;
 }
 lock(true);
 $('estadoEditor').textContent='Guardando...';
 let ok=false;
 try{
  if(editing){
   await updateDoc(doc(ref,editing.id),data);
  }else{
   const retry=!!pending;
   if(!pending)pending=doc(ref);
   let exists=false;
   if(retry){
    const old=await getDocFromServer(pending);
    exists=old.exists();
    if(exists&&old.data().usuarioUid!==uid)throw Error('Registro no autorizado');
   }
   if(exists)await updateDoc(pending,data);
   else await setDoc(pending,{
    ...data,usuarioUid:uid,fechaRegistro:serverTimestamp(),activo:true
   });
  }
  ok=true;
 }catch(e){
  $('estadoEditor').textContent='No se confirmo el guardado. '+error(e);
 }finally{lock(false);}
 if(ok){
  closeEditor();
  await load();
  if(loaded)$('estadoCultivos').textContent='Cultivo guardado correctamente. '+$('estadoCultivos').textContent;
 }
};

async function toggle(d){
 if(busy||!auth.currentUser)return;
 if(!confirm((d.activo?'Desactivar ':'Reactivar ')+d.nombreCultivo+'?'))return;
 lock(true);
 let ok=false,fail='';
 try{
  await updateDoc(doc(ref,d.id),{activo:!d.activo});
  ok=true;
 }catch(e){fail=error(e);}
 finally{lock(false);}
 if(ok)await load();
 else $('estadoCultivos').textContent=fail;
}

$('navCultivos').onclick=e=>{
 e.preventDefault();
 $('vistaDiagnostico').hidden=true;
 $('vistaHistorial').hidden=true;
 $('vistaCultivos').hidden=false;
 for(const id of ['navCultivos','navDiagnostico','navHistorial']){
  $(id).classList.toggle('active',id==='navCultivos');
  if(id==='navCultivos')$(id).setAttribute('aria-current','page');
  else $(id).removeAttribute('aria-current');
 }
 $('tituloModulo').textContent='Gestion de cultivos';
 $('subtituloModulo').textContent='Registro y administracion de cultivos.';
 $('menuLateral').classList.remove('mobile-open');
 $('menuBtn').setAttribute('aria-expanded','false');
 window.scrollTo(0,0);
 load();
};

$('nuevoCultivo').onclick=()=>openEditor();
$('cancelarCultivo').onclick=closeEditor;
$('recargarCultivos').onclick=load;
$('prevCultivos').onclick=()=>{page--;render();};
$('nextCultivos').onclick=()=>{page++;render();};
for(const id of ['buscarCultivo','filtroActivo','filtroDistrito','filtroRiesgo']){
 $(id).addEventListener('input',()=>{page=0;render();});
}