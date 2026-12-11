import {auth,db} from './firebase-config.js';
import {
 collection,doc,setDoc,updateDoc,getDocsFromServer,
 getDocFromServer,query,orderBy,limit,serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
const ref=k=>collection(db,k);
const uid=()=>auth.currentUser?.uid;
const msg=e=>e.code==='permission-denied'
 ?'Permiso denegado. Revisa las reglas de Firebase.'
 :(e.message||'Operacion no confirmada.');

async function leer(k){
 const campo=k==='diagnosticos'?'fecha':'fechaRegistro';
 const s=await getDocsFromServer(
  query(ref(k),orderBy(campo,'desc'),limit(501))
 );
 return {
  datos:s.docs.slice(0,500).map(d=>({...d.data(),id:d.id})),
  limitado:s.size>500
 };
}

function nodo(tag,text='',clase=''){
 const e=document.createElement(tag);
 e.textContent=text;
 if(clase)e.className=clase;
 return e;
}

function boton(text,fn,clase='btn btn-secondary'){
 const b=nodo('button',text,clase);
 b.type='button';
 b.onclick=fn;
 return b;
}

function fecha(v){
 return v?.toDate?v.toDate().toLocaleString(
  'es-PE',{timeZone:'America/Lima'}
 ):'-';
}

// SELECTORES DEL DIAGNOSTICO

const input=$('cultivoId');
const cultivo=document.createElement('select');
cultivo.id='cultivoId';
cultivo.name='cultivoId';
cultivo.required=true;
cultivo.add(new Option('Seleccione un cultivo',''));
input.replaceWith(cultivo);

const sector=document.createElement('select');
sector.id='sectorId';
sector.name='sectorId';
sector.add(new Option('Sin sector especifico',''));

const label=nodo('label','Sector');
label.htmlFor='sectorId';

const aviso=nodo('p','','gestion-aviso');
cultivo.after(label,sector,aviso);

let listaSectores=[],turnoSelect=0;

function actualizarSectores(anterior=''){
 sector.replaceChildren(new Option('Sin sector especifico',''));
 for(const d of listaSectores.filter(
  x=>x.activo&&x.cultivoId===cultivo.value
 )){
  sector.add(new Option(d.nombreSector,d.id));
 }
 if([...sector.options].some(o=>o.value===anterior)){
  sector.value=anterior;
 }
}

cultivo.addEventListener('change',()=>{
 actualizarSectores();
 sector.dispatchEvent(new Event('input'));
});

async function cargarSelectores(){
 if(!uid()||cultivo.disabled)return;
 const turno=++turnoSelect;
 const usuario=uid();
 aviso.textContent='Consultando cultivos y sectores...';
 try{
  const [c,s]=await Promise.all([
   leer('cultivos'),leer('sectores')
  ]);
  if(turno!==turnoSelect||uid()!==usuario||cultivo.disabled){
   if(turno===turnoSelect)aviso.textContent='';
   return;
  }

  const anterior=cultivo.value;
  const nombreAnterior=cultivo.selectedOptions[0]?.textContent;
  const sectorAnterior=sector.value;

  listaSectores=s.datos;

  cultivo.replaceChildren(new Option('Seleccione un cultivo',''));
  for(const d of c.datos.filter(x=>x.activo)){
   cultivo.add(new Option(d.nombreCultivo,d.id));
  }

  if([...cultivo.options].some(o=>o.value===anterior)){
   cultivo.value=anterior;
  }

  actualizarSectores(sectorAnterior);

  if(anterior!==cultivo.value
   ||nombreAnterior!==cultivo.selectedOptions[0]?.textContent
   ||sectorAnterior!==sector.value){
   cultivo.dispatchEvent(new Event('input'));
  }

  aviso.textContent=cultivo.options.length===1
   ?'Registra primero un cultivo activo.'
   :((c.limitado||s.limitado)?'Consulta limitada a 500 registros.':'');
 }catch(e){
  aviso.textContent=msg(e);
 }
}

const recargarSelector=boton(
 'Actualizar cultivos y sectores',cargarSelectores
);
aviso.after(recargarSelector);

// MODULOS DE GESTION

const config={
 sectores:{
  titulo:'Gestion de sectores',
  subtitulo:'Organiza los sectores de cada cultivo.',
  singular:'sector',
  campos:[
   ['cultivoId','Cultivo','refCultivo'],
   ['nombreSector','Nombre del sector','text',100],
   ['areaHa','Area (ha)','decimal'],
   ['cantidadArboles','Cantidad de arboles','integer'],
   ['observaciones','Observaciones','textarea',500]
  ],
  columnas:[
   ['nombreSector','Sector'],
   ['cultivoId','Cultivo'],
   ['areaHa','Area (ha)'],
   ['cantidadArboles','Arboles'],
   ['activo','Estado']
  ]
 },
 casos:{
  titulo:'Casos y seguimiento',
  subtitulo:'Registra casos asociados a diagnosticos guardados.',
  singular:'caso',
  campos:[
   ['diagnosticoId','Diagnostico','refDiagnostico'],
   ['titulo','Titulo del caso','text',150],
   ['descripcion','Descripcion','textarea',2000],
   ['prioridad','Prioridad',['Baja','Media','Alta']],
   ['seguimiento','Seguimiento','textarea',3000]
  ],
  columnas:[
   ['titulo','Caso'],
   ['diagnosticoId','Diagnostico'],
   ['prioridad','Prioridad'],
   ['estado','Estado'],
   ['fechaActualizacion','Actualizacion']
  ]
 },
 alertas:{
  titulo:'Gestion de alertas',
  subtitulo:'Registra y atiende alertas vinculadas a casos.',
  singular:'alerta',
  campos:[
   ['casoId','Caso relacionado','refCaso'],
   ['titulo','Titulo de alerta','text',150],
   ['mensaje','Mensaje','textarea',1000],
   ['nivel','Nivel',['Bajo','Medio','Alto']]
  ],
  columnas:[
   ['titulo','Alerta'],
   ['casoId','Caso'],
   ['mensaje','Mensaje'],
   ['nivel','Nivel'],
   ['estado','Estado']
  ]
 }
};

const vista=nodo('section','','main');
vista.id='vistaGestion';
vista.hidden=true;
document.querySelector('main.content').append(vista);

let generacion=0;
const nombresMenu={
 sectores:'Sectores',
 casos:'Casos y seguimiento',
 alertas:'Alertas'
};

const menus={};

for(const [k,nombre] of Object.entries(nombresMenu)){
 const a=[...document.querySelectorAll('.menu a')].find(
  x=>x.lastElementChild?.textContent.trim()===nombre
 );
 if(!a)throw Error('Menu no encontrado: '+nombre);
 a.removeAttribute('aria-disabled');
 a.removeAttribute('title');
 a.href='#'+k;
 menus[k]=a;
 a.onclick=e=>{e.preventDefault();abrir(k);};
}

function ocultarGestion(){
 generacion++;
 vista.hidden=true;
 for(const a of Object.values(menus)){
  a.classList.remove('active');
  a.removeAttribute('aria-current');
 }
}

document.addEventListener('click',e=>{
 const a=e.target.closest(
  '#navCultivos,#navDiagnostico,#volverDiagnostico,[data-historial]'
 );
 if(!a)return;
 ocultarGestion();
 if(a.id==='navDiagnostico'||a.id==='volverDiagnostico'){
  cargarSelectores();
 }
},true);

async function abrir(k){
 const g=++generacion;
 const cfg=config[k];

 for(const id of ['vistaCultivos','vistaDiagnostico','vistaHistorial']){
  $(id).hidden=true;
 }

 document.querySelectorAll('.menu a').forEach(a=>{
  a.classList.remove('active');
  a.removeAttribute('aria-current');
 });

 menus[k].classList.add('active');
 menus[k].setAttribute('aria-current','page');

 $('tituloModulo').textContent=cfg.titulo;
 $('subtituloModulo').textContent=cfg.subtitulo;
 $('menuLateral').classList.remove('mobile-open');
 $('menuBtn').setAttribute('aria-expanded','false');

 vista.hidden=false;
 vista.replaceChildren();
 window.scrollTo(0,0);

 const hero=nodo('div','','diagnostico-hero');
 const encabezado=nodo('div');
 encabezado.append(
  nodo('div','MangoAI - Gestion agricola','hero-eyebrow'),
  nodo('h2',cfg.titulo),
  nodo('p',cfg.subtitulo)
 );
 hero.append(encabezado);
 vista.append(hero);

 const panel=nodo('section','','panel cultivo-panel');
 const status=nodo('p','Consultando Firestore...');
 status.setAttribute('role','status');

 panel.append(status);
 vista.append(panel);

 try{
  const dependiente={
   sectores:'cultivos',
   casos:'diagnosticos',
   alertas:'casos'
  }[k];

  const [res,dep]=await Promise.all([leer(k),leer(dependiente)]);
  if(g!==generacion||!uid())return;

  const items=res.datos;
  const relaciones=dep.datos;
  const textoRelacion=d=>k==='sectores'?d.nombreCultivo
   :k==='casos'?d.cultivo+' - '+d.resultado+' - '+fecha(d.fecha)
   :d.titulo;

  const relacion=(id)=> {
   const d=relaciones.find(x=>x.id===id);
   return d?textoRelacion(d):id;
  };

  const editor=nodo('section','','panel cultivo-panel');
  editor.hidden=true;

  const tituloEditor=nodo('h2');
  const form=nodo('form');
  const grid=nodo('div','','cultivo-grid');
  const estadoEditor=nodo('p');
  estadoEditor.setAttribute('role','status');

  editor.append(tituloEditor,form);
  form.append(grid);

  vista.insertBefore(editor,panel);

  let editing=null,pending=null,busy=false;

  function mostrarEditor(d=null){
   if(busy)return;
   editing=d;
   pending=null;
   editor.hidden=false;
   tituloEditor.textContent=(d?'Editar ':'Registrar ')+cfg.singular;
   grid.replaceChildren();
   estadoEditor.textContent='';

   for(const [key,label,tipo,max] of cfg.campos){
    const l=nodo('label',label);
    let field;

    if(Array.isArray(tipo)){
     field=document.createElement('select');
     tipo.forEach(t=>field.add(new Option(t,t)));
    }else if(tipo.startsWith('ref')){
     field=document.createElement('select');
     field.add(new Option('Seleccione...',''));

     for(const r of relaciones){
      if(k==='sectores'&&!r.activo)continue;
      if(k==='casos'&&!d&&items.some(x=>x.diagnosticoId===r.id))continue;
      field.add(new Option(textoRelacion(r),r.id));
     }
     if(d&&![...field.options].some(o=>o.value===d[key])){
      field.add(new Option(relacion(d[key]),d[key]));
     }
     field.disabled=!!d;
    }else if(tipo==='textarea'){
     field=document.createElement('textarea');
     field.rows=3;
     field.maxLength=max;
    }else{
     field=document.createElement('input');
     if(tipo==='decimal'||tipo==='integer'){
      field.type='number';
      field.min=tipo==='integer'?'1':'0.01';
      field.step=tipo==='integer'?'1':'0.01';
     }else field.maxLength=max;
    }

    field.name=key;
    field.required=tipo!=='textarea'||key==='mensaje';

    if(d)field.value=d[key]??'';

    l.append(field);
    grid.append(l);
   }

   if(k==='casos'&&d){
    const l=nodo('label','Estado');
    const s=document.createElement('select');
    s.name='estado';
    ['Abierto','En seguimiento','Cerrado'].forEach(
     t=>s.add(new Option(t,t))
    );
    s.value=d.estado;
    l.append(s);
    grid.append(l);
   }

   editor.scrollIntoView({block:'nearest'});
  }

  const guardar=nodo('button','Guardar '+cfg.singular,'btn');
  guardar.type='submit';

  const acciones=nodo('div','','cultivo-actions');
  acciones.append(guardar,boton('Cancelar',()=>{
   if(!busy)editor.hidden=true;
  }));

  form.append(acciones,estadoEditor);

  form.onsubmit=async e=>{
   e.preventDefault();
   if(busy||!uid()||g!==generacion)return;

   const data={};
   for(const [key,label,tipo] of cfg.campos){
    const field=form.elements.namedItem(key);
    let v=field.value.trim();

    if(tipo==='decimal'||tipo==='integer'){
     v=Number(v);
     if(!Number.isFinite(v)||v<=0||
      (tipo==='integer'&&!Number.isSafeInteger(v))){
      estadoEditor.textContent='Revisa los campos numericos.';
      return;
     }
    }else if(field.required&&!v){
     estadoEditor.textContent='Completa los campos obligatorios.';
     return;
    }

    data[key]=v;
   }

   busy=true;
   guardar.disabled=true;
   estadoEditor.textContent='Guardando en Firebase...';

   try{
    if(editing){
     if(k==='sectores')delete data.cultivoId;
     if(k==='casos'){
      delete data.diagnosticoId;
      data.estado=form.elements.namedItem('estado').value;
      data.fechaActualizacion=serverTimestamp();
     }
     await updateDoc(doc(ref(k),editing.id),data);
    }else{
     if(!pending){
      pending=k==='casos'
       ?doc(ref(k),data.diagnosticoId)
       :doc(ref(k));
     }

     const existente=await getDocFromServer(pending);
     if(existente.exists()){
      throw Error('El registro ya existe. Actualiza la lista.');
     }

     data.usuarioUid=uid();
     data.fechaRegistro=serverTimestamp();

     if(k==='sectores')data.activo=true;

     if(k==='casos'){
      data.estado='Abierto';
      data.fechaActualizacion=serverTimestamp();
     }

     if(k==='alertas'){
      data.estado='Pendiente';
      data.fechaActualizacion=serverTimestamp();
     }

     await setDoc(pending,data);
    }

    if(g===generacion){
     await abrir(k);
    }
   }catch(err){
    estadoEditor.textContent='Guardado no confirmado. '+msg(err);
   }finally{
    busy=false;
    guardar.disabled=false;
   }
  };

  hero.append(boton('+ Nuevo '+cfg.singular,
   ()=>mostrarEditor(),'hero-link primary'));

  const toolbar=nodo('div','','cultivo-actions');
  const buscar=document.createElement('input');
  buscar.placeholder='Buscar registros...';
  buscar.className='gestion-buscar';

  toolbar.append(buscar,boton('Actualizar',()=>abrir(k)));

  const table=nodo('table','','historial-table');
  const thead=nodo('thead');
  const head=nodo('tr');

  for(const [,label] of cfg.columnas)head.append(nodo('th',label));
  head.append(nodo('th','Acciones'));
  thead.append(head);

  const tbody=nodo('tbody');
  table.append(thead,tbody);

  const scroll=nodo('div','','historial-scroll');
  scroll.append(table);

  panel.replaceChildren(
   nodo('h2','Registros guardados'),toolbar,status,scroll
  );

  function pintar(){
   tbody.replaceChildren();

   const q=buscar.value.toLowerCase().trim();
   const list=items.filter(d=>
    cfg.columnas.map(([key])=>String(d[key]??'')).join(' ')
    .toLowerCase().includes(q)
   );

   for(const d of list){
    const tr=nodo('tr');

    for(const [key] of cfg.columnas){
     let value=d[key];

     if(['cultivoId','diagnosticoId','casoId'].includes(key)){
      value=relacion(value);
     }
     if(key==='activo')value=value?'Activo':'Desactivado';
     if(key==='fechaActualizacion')value=fecha(value);

     tr.append(nodo('td',String(value??'-')));
    }

    const td=nodo('td');

    if(k!=='alertas'){
     td.append(boton('Editar',()=>mostrarEditor(d)));
    }

    if(k==='sectores'||k==='alertas'){
     const texto=k==='sectores'
      ?(d.activo?'Desactivar':'Reactivar')
      :(d.estado==='Pendiente'?'Atender':'Reabrir');

     td.append(boton(texto,async()=>{
      if(busy||!uid()||g!==generacion)return;
      if(!confirm(texto+' este registro?'))return;

      busy=true;
      try{
       const cambios=k==='sectores'
        ?{activo:!d.activo}
        :{
         estado:d.estado==='Pendiente'?'Atendida':'Pendiente',
         fechaActualizacion:serverTimestamp()
        };

       await updateDoc(doc(ref(k),d.id),cambios);
       if(g===generacion)await abrir(k);
      }catch(e){status.textContent=msg(e);}
      finally{busy=false;}
     }));
    }

    tr.append(td);
    tbody.append(tr);
   }

   status.textContent=list.length+' registro(s).'
    +((res.limitado||dep.limitado)?' Consulta limitada a 500 registros por coleccion.':'');
  }

  buscar.oninput=pintar;
  pintar();

 }catch(e){
  if(g===generacion){
   status.textContent=msg(e);
   panel.append(boton('Reintentar',()=>abrir(k)));
  }
 }
}

// CARGA POSTERIOR A LA AUTENTICACION

const app=$('appPrivada');

const observer=new MutationObserver(()=>{
 if(!app.hidden)cargarSelectores();
});

observer.observe(app,{
 attributes:true,
 attributeFilter:['hidden']
});

if(!app.hidden)cargarSelectores();
document.addEventListener('mango:salirGestion',ocultarGestion);