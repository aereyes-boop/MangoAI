import {auth,db} from './firebase-config.js';
import {
 collection,doc,setDoc,getDocsFromServer,
 query,orderBy,limit,serverTimestamp
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const $=id=>document.getElementById(id);
const uid=()=>auth.currentUser?.uid;

const vista=document.createElement('section');
vista.id='vistaAnalitica';
vista.className='main';
vista.hidden=true;
document.querySelector('main.content').append(vista);

const modulos={
 dashboard:'Dashboard',
 mapa:'Mapa de cultivos',
 verificar:'Verificación fitosanitaria',
 reportes:'Reportes',
 comparar:'Antes y después'
};

const menus={};
let generacion=0;
let limitado=false;

function el(tag,text='',clase=''){
 const e=document.createElement(tag);
 e.textContent=text;
 if(clase)e.className=clase;
 return e;
}

function boton(text,fn,clase='btn btn-secondary'){
 const b=el('button',text,clase);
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

function error(e){
 return e.code==='permission-denied'
 ?'Permiso denegado. Comprueba las reglas de Firebase.'
 :(e.message||'Operacion no confirmada.');
}

async function leer(k){
 const campo=k==='diagnosticos'?'fecha':
 ['cultivos','sectores','casos','alertas'].includes(k)
 ?'fechaRegistro':'fecha';

 const snap=await getDocsFromServer(
  query(collection(db,k),orderBy(campo,'desc'),limit(501))
 );

 if(snap.size>500)limitado=true;

 return snap.docs.slice(0,500).map(d=>({
  ...d.data(),id:d.id
 }));
}

const fecha=v=>v?.toDate?v.toDate().toLocaleString(
 'es-PE',{timeZone:'America/Lima'}
):'Sin fecha';

const dia=v=>v?.toDate
 ?new Date(v.toDate().getTime()-18000000)
 .toISOString().slice(0,10):'';

const promedio=arr=>arr.length
 ?arr.reduce((a,b)=>a+b,0)/arr.length:null;

const formato=(n,dec=2)=>Number.isFinite(n)
 ?n.toFixed(dec):'Sin datos';

function tabla(parent,headers,rows){
 const wrap=el('div','','historial-scroll');
 const t=el('table','','historial-table');
 const head=el('thead');
 const tr=el('tr');

 headers.forEach(h=>tr.append(el('th',h)));
 head.append(tr);
 const body=el('tbody');

 for(const row of rows){
  const r=el('tr');
  for(const v of row){
   const td=el('td');
   if(v instanceof Node)td.append(v);
   else td.textContent=String(v??'—');
   r.append(td);
  }
  body.append(r);
 }

 t.append(head,body);
 wrap.append(t);
 parent.append(wrap);

 if(!rows.length)parent.append(
  el('p','No hay registros disponibles.')
 );
}

function kpis(datos){
 const cont=el('div','','analitica-kpis');

 for(const [nombre,valor] of datos){
  const p=el('div','','panel');
  p.append(el('span',nombre),el('strong',String(valor)));
  cont.append(p);
 }

 vista.append(cont);
}

function distribucion(parent,items){
 const counts={};
 for(const d of items){
  const k=d.resultado||'Sin clasificacion';
  counts[k]=(counts[k]||0)+1;
 }

 for(const [k,n] of Object.entries(counts)){
  const row=el('div','','analitica-bar-row');
  const bar=el('div','','analitica-bar');
  const fill=el('div');
  fill.style.width=(n/items.length*100)+'%';
  bar.append(fill);
  row.append(el('span',k+' - '+n),bar);
  parent.append(row);
 }

 if(!items.length)parent.append(el('p','Sin diagnosticos.'));
}

function form(parent){
 const f=el('form','','analitica-form');
 parent.append(f);
 return f;
}

function campo(f,key,label,tipo='text',opts={}){
 const l=el('label',label);
 let input;

 if(tipo==='select'){
  input=document.createElement('select');
  for(const [value,text] of opts.options){
   input.add(new Option(text,value));
  }
 }else if(tipo==='textarea'){
  input=document.createElement('textarea');
  input.rows=3;
 }else{
  input=document.createElement('input');
  input.type=tipo;
 }

 input.name=key;
 input.required=opts.required!==false;

 for(const k of ['min','max','step','maxLength']){
  if(opts[k]!==undefined)input[k]=opts[k];
 }

 if(opts.value!==undefined)input.value=opts.value;

 l.append(input);
 f.append(l);
 return input;
}

function guardar(f,text,fn){
 const b=el('button',text,'btn');
 b.type='submit';
 const estado=el('p','','analitica-status');
 estado.setAttribute('role','status');

 f.append(b,estado);

 f.onsubmit=async e=>{
  e.preventDefault();
  if(b.disabled||!uid())return;

  b.disabled=true;
  estado.textContent='Guardando en Firebase...';

  try{
   await fn();
   estado.textContent='Guardado correctamente.';
  }catch(e){
   estado.textContent=error(e);
  }finally{
   b.disabled=false;
  }
 };
}

function guardarDoc(k,id,data){
 if(!id||!uid())throw Error('Selecciona un registro.');

 return setDoc(doc(db,k,id),{
  ...data,usuarioUid:uid(),fecha:serverTimestamp()
 });
}

function opcionDiagnostico(d){
 return d.cultivo+' | '+d.resultado+' | '+fecha(d.fecha);
}

// DASHBOARD

async function dashboard(g){
 const [c,d,s,ca,a,v]=await Promise.all([
  leer('cultivos'),leer('diagnosticos'),leer('sectores'),
  leer('casos'),leer('alertas'),leer('verificaciones')
 ]);

 if(g!==generacion)return;

 const activos=c.filter(x=>x.activo);
 const confianza=promedio(d.map(x=>x.confianza)
 .filter(Number.isFinite));

 const tiempo=promedio(d.map(x=>x.tiempoSegundos)
 .filter(Number.isFinite));

 kpis([
  ['Cultivos activos',activos.length],
  ['Area monitoreada (ha)',formato(
   activos.reduce((n,x)=>n+Number(x.areaHa||0),0)
  )],
  ['Arboles activos',activos.reduce(
   (n,x)=>n+Number(x.cantidadArboles||0),0
  )],
  ['Sectores activos',s.filter(x=>x.activo).length],
  ['Diagnosticos guardados',d.length],
  ['Casos abiertos',ca.filter(x=>x.estado!=='Cerrado').length],
  ['Alertas pendientes',a.filter(x=>x.estado==='Pendiente').length],
  ['Verificaciones validadas',v.filter(x=>x.estado==='Validado').length],
  ['Confianza media IA',formato(confianza)+(confianza===null?'':' %')],
  ['Inferencia media',formato(tiempo,3)+(tiempo===null?'':' s')]
 ]);

 distribucion(panel('Distribucion de resultados'),d);

 tabla(panel('Ultimos diagnosticos'),
 ['Fecha','Cultivo','Resultado','Confianza'],
 d.slice(0,10).map(x=>[
  fecha(x.fecha),x.cultivo,x.resultado,
  typeof x.confianza==='number'
  ?x.confianza.toFixed(2)+' %':'No evaluada'
 ]));

 vista.append(el('p',
 'La confianza del modelo no equivale a exactitud diagnostica. Los indicadores se calculan con los registros consultados.'
 ));
}

// MAPA DE CULTIVOS

async function mapa(g){
 const [cultivos,ubicaciones]=await Promise.all([
  leer('cultivos'),leer('ubicaciones')
 ]);

 if(g!==generacion)return;

 const activos=cultivos.filter(x=>x.activo);
 const p=panel('Registrar coordenadas del cultivo');

 p.append(el('p',
 'Introduce coordenadas reales obtenidas en campo. No se asignan ubicaciones automaticamente.'
 ));

 const f=form(p);

 const sel=campo(f,'cultivo','Cultivo','select',{
  options:[['','Seleccione...'],...activos.map(
   x=>[x.id,x.nombreCultivo+' - '+x.distrito]
  )]
 });

 const lat=campo(f,'lat','Latitud','number',{
  min:-85,max:85,step:'any'
 });

 const lon=campo(f,'lon','Longitud','number',{
  min:-180,max:180,step:'any'
 });

 const cargar=()=>{
  const u=ubicaciones.find(x=>x.id===sel.value);
  lat.value=u?.latitud??'';
  lon.value=u?.longitud??'';
 };

 sel.onchange=cargar;

 guardar(f,'Guardar ubicacion',async()=>{
  await guardarDoc('ubicaciones',sel.value,{
   latitud:Number(lat.value),
   longitud:Number(lon.value)
  });

  if(g===generacion)await abrir('mapa');
 });

 const mp=panel('Mapa geografico');
 mp.append(el('p',
 'Selecciona Ver mapa para consultar la ubicacion registrada mediante OpenStreetMap.'
 ));

 const mapaCont=el('div');
 mp.append(mapaCont);

 function mostrar(u,nombre){
  const a=Number(u.latitud),b=Number(u.longitud);
  const box=[
   Math.max(-180,b-.01),
   Math.max(-85,a-.01),
   Math.min(180,b+.01),
   Math.min(85,a+.01)
  ].join(',');

  const iframe=document.createElement('iframe');
  iframe.title='Mapa de '+nombre;
  iframe.loading='lazy';
  iframe.className='analitica-mapa';
  iframe.src='https://www.openstreetmap.org/export/embed.html?bbox='
   +encodeURIComponent(box)
   +'&layer=mapnik&marker='
   +encodeURIComponent(a+','+b);

  mapaCont.replaceChildren(el('h3',nombre),iframe);
 }

 tabla(panel('Cultivos y ubicaciones'),
 ['Cultivo','Distrito','Latitud','Longitud','Mapa'],
 cultivos.map(c=>{
  const u=ubicaciones.find(x=>x.id===c.id);

  return [
   c.nombreCultivo,c.distrito,
   u?.latitud??'Sin registrar',
   u?.longitud??'Sin registrar',
   u?boton('Ver mapa',()=>mostrar(u,c.nombreCultivo))
    :'Pendiente'
  ];
 }));
}

// VERIFICACION FITOSANITARIA

async function verificar(g){
 const [d,v]=await Promise.all([
  leer('diagnosticos'),leer('verificaciones')
 ]);

 if(g!==generacion)return;

 kpis([
  ['Diagnosticos consultados',d.length],
  ['Validados',d.filter(x=>v.some(
   y=>y.id===x.id&&y.estado==='Validado'
  )).length],
  ['Pendientes de validacion',d.filter(x=>!v.some(
   y=>y.id===x.id&&y.estado==='Validado'
  )).length]
 ]);

 const p=panel('Registrar revision fitosanitaria');
 const f=form(p);

 const sel=campo(f,'diagnostico','Diagnostico','select',{
  options:[['','Seleccione...'],...d.map(
   x=>[x.id,opcionDiagnostico(x)]
  )]
 });

 const estado=campo(f,'estado','Estado','select',{
  options:[
   ['En revisión','En revision'],
   ['Validado','Validado']
  ]
 });

 const resultado=campo(f,'resultado','Resultado verificado','text',{
  maxLength:120,required:false
 });

 const responsable=campo(f,'responsable','Responsable de campo','text',{
  maxLength:80,required:false
 });

 const cargo=campo(f,'cargo','Cargo o funcion','text',{
  maxLength:70,required:false
 });

 const obs=campo(f,'obs','Observaciones','textarea',{
  maxLength:500
 });

 const confirma=campo(f,'confirma',
 'Confirmo que se realizo una revision real de campo',
 'checkbox',{required:false});

 sel.onchange=()=>{
  const old=v.find(x=>x.id===sel.value);
  estado.value=old?.estado||'En revisión';
  resultado.value=old?.resultadoVerificado||'';
  responsable.value=old?.responsable||'';
  cargo.value=old?.cargo||'';
  obs.value=old?.observaciones||'';
  confirma.checked=false;
 };

 guardar(f,'Guardar verificacion',async()=>{
  if(obs.value.trim().length<10){
   throw Error('Escribe al menos 10 caracteres de observaciones.');
  }

  if(estado.value==='Validado'&&(
   !confirma.checked||resultado.value.trim().length<3
   ||responsable.value.trim().length<3
   ||cargo.value.trim().length<3
  )){
   throw Error('Para validar se requiere una revision real, resultado, responsable y cargo.');
  }

  await guardarDoc('verificaciones',sel.value,{
   estado:estado.value,
   resultadoVerificado:resultado.value.trim(),
   responsable:responsable.value.trim(),
   cargo:cargo.value.trim(),
   observaciones:obs.value.trim(),
   confirmacionCampo:confirma.checked
  });

  if(g===generacion)await abrir('verificar');
 });

 tabla(panel('Verificaciones registradas'),
 ['Cultivo','Prediccion IA','Resultado verificado','Estado','Responsable'],
 d.map(x=>{
  const y=v.find(z=>z.id===x.id);

  return [
   x.cultivo,x.resultado,y?.resultadoVerificado||'—',
   y?.estado||'Pendiente',y?.responsable||'—'
  ];
 }));
}

// REPORTES Y CSV

function descargarCSV(headers,rows){
 function celda(v){
  let s=String(v??'');

  // Evita formulas involuntarias al abrir Excel.
  if(/^\s*[=+\-@\t\r]/.test(s))s="'"+s;

  return '"'+s.replace(/"/g,'""')+'"';
 }

 const csv='\uFEFF'+[headers,...rows].map(
  r=>r.map(celda).join(';')
 ).join('\r\n');

 const url=URL.createObjectURL(new Blob(
  [csv],{type:'text/csv;charset=utf-8'}
 ));

 const a=document.createElement('a');
 a.href=url;
 a.download='MangoAI_Reporte.csv';
 a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function reportes(g){
 const [d,v]=await Promise.all([
  leer('diagnosticos'),leer('verificaciones')
 ]);

 if(g!==generacion)return;

 const p=panel('Filtros del reporte');
 const f=form(p);

 const desde=campo(f,'desde','Desde','date',{required:false});
 const hasta=campo(f,'hasta','Hasta','date',{required:false});

 const clase=campo(f,'clase','Resultado','select',{
  required:false,
  options:[['','Todos'],...Array.from(new Set(
   d.map(x=>x.resultado)
  )).map(x=>[x,x])]
 });

 const cultivo=campo(f,'cultivo','Cultivo','select',{
  required:false,
  options:[['','Todos'],...Array.from(new Set(
   d.map(x=>x.cultivo)
  )).map(x=>[x,x])]
 });

 f.onsubmit=e=>e.preventDefault();

 const resultado=panel('Resultados del reporte');

 const headers=[
  'Fecha','Cultivo','Resultado',
  'Confianza (%)','Inferencia (s)','Verificacion'
 ];

 function datos(){
  if(desde.value&&hasta.value&&desde.value>hasta.value){
   throw Error('El rango de fechas no es valido.');
  }

  return d.filter(x=>
   (!desde.value||dia(x.fecha)>=desde.value)
   &&(!hasta.value||dia(x.fecha)<=hasta.value)
   &&(!clase.value||x.resultado===clase.value)
   &&(!cultivo.value||x.cultivo===cultivo.value)
  ).map(x=>[
   fecha(x.fecha),x.cultivo,x.resultado,
   x.confianza??'No evaluada',
   x.tiempoSegundos??'No evaluado',
   v.find(y=>y.id===x.id)?.estado||'Pendiente'
  ]);
 }

 function pintar(){
  resultado.replaceChildren(el('h2','Resultados del reporte'));

  try{
   const rows=datos();
   resultado.append(el('p',rows.length+' registros.'));
   tabla(resultado,headers,rows);
  }catch(e){
   resultado.append(el('p',error(e)));
  }
 }

 f.append(boton('Aplicar filtros',pintar));

 f.append(boton('Exportar CSV para Excel',()=>{
  try{descargarCSV(headers,datos());}
  catch(e){alert(error(e));}
 }));

 f.append(boton('Imprimir reporte',()=>window.print()));

 pintar();
}

// COMPARACION ANTES Y DESPUES

async function comparar(g){
 const [d,m,v]=await Promise.all([
  leer('diagnosticos'),
  leer('mediciones'),
  leer('verificaciones')
 ]);

 if(g!==generacion)return;

 const aptos=m.filter(x=>
  x.afectacionInicial>0
  &&v.some(y=>y.id===x.id&&y.estado==='Validado')
  &&d.some(y=>y.id===x.id&&y.confianza>=60)
 );

 const cambios=aptos.map(x=>
  (x.afectacionInicial-x.afectacionActual)
  /x.afectacionInicial*100
 );

 kpis([
  ['Mediciones registradas',m.length],
  ['Pares aptos para reporte',aptos.length],
  ['Variacion relativa media',
   cambios.length?formato(promedio(cambios))+' %':'Sin datos']
 ]);

 const p=panel('Registrar mediciones de afectacion');

 p.append(el('p',
 'Registra porcentajes observados en campo usando el mismo procedimiento y unidad de medicion. No uses la confianza del modelo como porcentaje de afectacion.'
 ));

 const f=form(p);

 const sel=campo(f,'diagnostico','Diagnostico','select',{
  options:[['','Seleccione...'],...d.map(
   x=>[x.id,opcionDiagnostico(x)]
  )]
 });

 const antes=campo(f,'antes','Afectacion inicial (%)','number',{
  min:0,max:100,step:'any'
 });

 const despues=campo(f,'despues','Afectacion actual (%)','number',{
  min:0,max:100,step:'any'
 });

 const fi=campo(f,'fi','Fecha inicial','date');
 const ff=campo(f,'ff','Fecha actual','date');

 const metodo=campo(f,'metodo',
 'Procedimiento de medicion comparable','textarea',{
  maxLength:500
 });

 sel.onchange=()=>{
  const old=m.find(x=>x.id===sel.value);

  antes.value=old?.afectacionInicial??'';
  despues.value=old?.afectacionActual??'';
  fi.value=old?.fechaInicial?.toDate()
   .toISOString().slice(0,10)||'';
  ff.value=old?.fechaActual?.toDate()
   .toISOString().slice(0,10)||'';
  metodo.value=old?.metodo||'';
 };

 guardar(f,'Guardar mediciones',async()=>{
  const inicio=new Date(fi.value+'T00:00:00Z');
  const fin=new Date(ff.value+'T00:00:00Z');

  if(!Number.isFinite(inicio.getTime())
   ||!Number.isFinite(fin.getTime())
   ||inicio>fin||fin>new Date()){
   throw Error('Revisa las fechas de medicion.');
  }

  if(!metodo.value.trim()){
   throw Error('Indica el procedimiento de medicion.');
  }

  await guardarDoc('mediciones',sel.value,{
   afectacionInicial:Number(antes.value),
   afectacionActual:Number(despues.value),
   fechaInicial:inicio,
   fechaActual:fin,
   metodo:metodo.value.trim()
  });

  if(g===generacion)await abrir('comparar');
 });

 tabla(panel('Comparacion de resultados'),
 ['Cultivo','Antes (%)','Despues (%)','Variacion relativa','Estado'],
 m.map(x=>{
  const diag=d.find(y=>y.id===x.id);
  const cambio=x.afectacionInicial>0
   ?(x.afectacionInicial-x.afectacionActual)
    /x.afectacionInicial*100
   :null;

  return [
   diag?.cultivo||x.id,
   x.afectacionInicial,
   x.afectacionActual,
   cambio===null?'No calculable':formato(cambio)+' %',
   aptos.some(y=>y.id===x.id)
    ?'Apto para reporte':'Pendiente de validacion'
  ];
 }));

 vista.append(el('p',
 'La variacion es descriptiva y no demuestra por si sola que MangoAI sea la causa de una reduccion.'
 ));
}

// NAVEGACION

const funciones={
 dashboard,mapa,verificar,reportes,comparar
};

async function abrir(k){
 if(!uid())return;

 const g=++generacion;

 document.dispatchEvent(new Event('mango:salirGestion'));

 for(const id of [
  'vistaCultivos','vistaDiagnostico',
  'vistaHistorial','vistaGestion'
 ]){
  if($(id))$(id).hidden=true;
 }

 document.querySelectorAll('.menu a').forEach(a=>{
  a.classList.remove('active');
  a.removeAttribute('aria-current');
 });

 menus[k].classList.add('active');
 menus[k].setAttribute('aria-current','page');

 $('tituloModulo').textContent=modulos[k];
 $('subtituloModulo').textContent='MangoAI - Gestion fitosanitaria en la nube.';

 $('menuLateral').classList.remove('mobile-open');
 $('menuBtn').setAttribute('aria-expanded','false');

 vista.hidden=false;
 vista.replaceChildren();
 window.scrollTo(0,0);

 const hero=el('div','','diagnostico-hero');
 const info=el('div');

 info.append(
  el('div','MangoAI - Agricultura inteligente','hero-eyebrow'),
  el('h2',modulos[k]),
  el('p','Gestion de registros almacenados en Firebase.')
 );

 hero.append(info,boton('Actualizar',()=>abrir(k),'hero-link primary'));
 vista.append(hero);

 const status=el('p','Consultando Firebase...');
 vista.append(status);
 limitado=false;

 try{
  await funciones[k](g);

  if(g===generacion){
   status.textContent=limitado
    ?'Consulta limitada a 500 registros por coleccion.'
    :'Datos consultados correctamente.';
  }
 }catch(e){
  if(g===generacion)status.textContent=error(e);
 }
}

for(const [k,nombre] of Object.entries(modulos)){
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
