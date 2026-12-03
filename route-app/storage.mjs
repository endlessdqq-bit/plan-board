// Telegram CloudStorage: isolated from Jarvis' existing Firebase board/finance data.
const PREFIX='marshrut_v1_',HEAD=PREFIX+'head';
export function telegram(){
 try{if(window.parent!==window&&window.parent.location.origin===window.location.origin)return window.parent.Telegram?.WebApp;}catch{}
 return window.Telegram?.WebApp;
}
export function validate(data){
 if(!data||typeof data!=='object')throw Error('Файл не является резервной копией Маршрута');
 const clean={};
 if(Number.isInteger(data.planVersion)&&data.planVersion>=0&&data.planVersion<=100)clean.planVersion=data.planVersion;
 for(const name of ['chains','tasks','notes','ideas']){
  if(!Array.isArray(data[name])||data[name].length>3000)throw Error('Некорректный раздел: '+name);
  const ids=new Set();
  clean[name]=data[name].map(item=>{
   if(!item||typeof item.id!=='string'||!item.id||ids.has(item.id)||typeof item.title!=='string')throw Error('Некорректная запись: '+name);
   ids.add(item.id);const c={};
   for(const k of ['id','title','body','description','goal','month','kind','audience','window','economy','budget','stop','date','chainId','stepId','status'])if(item[k]!==undefined){if(typeof item[k]!=='string')throw Error('Некорректное поле '+k);c[k]=item[k];}
   c.done=!!item.done;
   if(name==='chains'){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.month)||!Array.isArray(item.steps)||item.steps.length>500)throw Error('Некорректная цепочка');
    const stepIds=new Set();c.steps=item.steps.map(s=>{if(!s||typeof s.id!=='string'||stepIds.has(s.id)||typeof s.title!=='string')throw Error('Некорректный шаг');stepIds.add(s.id);return {id:s.id,title:s.title,description:typeof s.description==='string'?s.description:'',result:typeof s.result==='string'?s.result:'',date:typeof s.date==='string'?s.date:'',minutes:Math.max(5,Math.min(10000,Number(s.minutes)||30)),done:!!s.done};});
   }
   return c;
  });
 }
 for(const task of clean.tasks){if(task.stepId&&!clean.chains.some(c=>c.id===task.chainId&&c.steps.some(s=>s.id===task.stepId)))throw Error('Задача ссылается на отсутствующий шаг. Проверь резервную копию.');}
 if(JSON.stringify(clean).length>1200000)throw Error('План слишком большой. Сохрани архив старых цепочек.');
 return clean;
}
export function mergeData(current,incoming){
 const safe=validate(incoming),next=structuredClone(current);
 for(const group of ['chains','tasks','notes','ideas']){const map=new Map(next[group].map(x=>[x.id,x]));for(const x of safe[group])map.set(x.id,x);next[group]=[...map.values()];}return validate(next);
}
function call(cs,method,...args){return new Promise((resolve,reject)=>{
 const timer=setTimeout(()=>reject(Error('Telegram не подтвердил операцию. Обнови данные перед повтором.')),15000);
 cs[method](...args,(err,value)=>{clearTimeout(timer);err?reject(Error('Ошибка Telegram: '+String(err))):resolve(value)});
});}
async function encode(data){
 const bytes=new TextEncoder().encode(JSON.stringify(data));let output=bytes,format='plain';
 if(typeof CompressionStream!=='undefined'){output=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());format='gzip';}
 let raw='';for(const b of output)raw+=String.fromCharCode(b);return {payload:btoa(raw),format};
}
async function decode(payload,format){
 const bytes=Uint8Array.from(atob(payload),c=>c.charCodeAt(0));
 let result=bytes;if(format==='gzip'){if(typeof DecompressionStream==='undefined')throw Error('Обнови Telegram для чтения сохранённого плана');result=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());}
 return validate(JSON.parse(new TextDecoder().decode(result)));
}
function manifest(raw){if(!raw)return null;const m=JSON.parse(raw);if(m.v!==1||typeof m.id!=='string'||!Number.isInteger(m.count)||m.count<1||m.count>150||!/^\d+_[a-f0-9-]+$/.test(m.id)||!['gzip','plain'].includes(m.format))throw Error('Повреждены сведения о сохранении. Не перезаписывай данные; используй резервную копию.');return m;}
export function createStore({cs,seed,local,now=()=>Date.now(),random=()=>crypto.randomUUID()}){
 const localKey=PREFIX+'browser';
 return {
  mode:cs?'Telegram · облако':'Только этот браузер',
  async load(){
   if(!cs){const raw=local.getItem(localKey);if(!raw)return {data:structuredClone(seed),revision:null};const x=JSON.parse(raw);return {data:validate(x.data),revision:x.revision};}
   for(let attempt=0;attempt<3;attempt++){
    const raw=await call(cs,'getItem',HEAD),m=manifest(raw);
    if(!m)return {data:structuredClone(seed),revision:null};
    const keys=Array.from({length:m.count},(_,i)=>PREFIX+m.id+'_'+i);const values=await call(cs,'getItems',keys);
    if(keys.some(k=>typeof values[k]!=='string'||!values[k]))throw Error('Не удалось прочитать все части плана. Повтори загрузку.');
    const data=await decode(keys.map(k=>values[k]).join(''),m.format);
    if(await call(cs,'getItem',HEAD)===raw)return {data,revision:m.id};
   }throw Error('План меняется на другом устройстве. Повтори загрузку.');
  },
  async save(data,revision){
   const safe=validate(data),id=now()+'_'+random();
   if(!cs){const raw=local.getItem(localKey);const current=raw?JSON.parse(raw).revision:null;if(current!==revision)throw Error('План изменён в другой вкладке. Обнови данные.');local.setItem(localKey,JSON.stringify({data:safe,revision:id}));return {revision:id};}
   const raw=await call(cs,'getItem',HEAD),old=manifest(raw);if((old?.id||null)!==revision)throw Error('План изменился на другом устройстве. Обнови данные и повтори действие.');
   const {payload,format}=await encode(safe),parts=payload.match(/.{1,3500}/g)||[];
   if(parts.length>150)throw Error('План слишком большой для Telegram. Экспортируй старые цепочки.');
   // Publish a manifest only after every immutable chunk is acknowledged.
   for(let i=0;i<parts.length;i++){if(await call(cs,'setItem',PREFIX+id+'_'+i,parts[i])!==true)throw Error('Telegram не подтвердил сохранение части плана');}
   if(await call(cs,'getItem',HEAD)!==raw)throw Error('Другой сеанс сохранил изменения. Обнови данные; твоя операция не опубликована.');
   const next=JSON.stringify({v:1,id,count:parts.length,format,previous:old?.id||null});
   if(await call(cs,'setItem',HEAD,next)!==true)throw Error('Telegram не подтвердил сохранение');
   if(await call(cs,'getItem',HEAD)!==next)throw Error('Одновременное изменение на другом устройстве. Обнови данные.');
   // Retain current/previous snapshots and recent in-flight writes. Never touch other bot keys.
   try{const head=manifest(await call(cs,'getItem',HEAD));const keys=await call(cs,'getKeys');const obsolete=keys.filter(k=>{const match=k.match(/^marshrut_v1_(\d+_[a-f0-9-]+)_\d+$/);return match&&match[1]!==head.id&&match[1]!==head.previous&&Number(match[1].split('_')[0])<now()-60000;});if(obsolete.length)await call(cs,'removeItems',obsolete);}catch{}
   return {revision:id};
  }
 };
}
let instance;
export function getStore(seed){if(!instance){const tg=telegram();if(tg?.initData){if(!tg.isVersionAtLeast?.('6.9')||!tg.CloudStorage)throw Error('Обнови Telegram: для синхронизации нужна версия с CloudStorage');instance=createStore({cs:tg.CloudStorage,seed});}else instance=createStore({seed,local:window.localStorage});}return instance;}
