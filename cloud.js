// Synchroniseert de lokale activiteiten met Supabase. Gebruikt door index.html en dashboard.html.
//
// Verwijderen is een markering, geen echte verwijdering: zou de rij verdwijnen, dan denkt een ander
// apparaat dat zijn eigen kopie nog geüpload moet worden en komt de activiteit terug. De markering
// staat in `notes`, omdat de Garmin-functie die kolom bij opnieuw ophalen niet overschrijft.
(function(root){
const DELETED='__verwijderd__';
const FIELDS='user_id,client_id';
function toRow(a,userId){return {user_id:userId,client_id:a.client_id,activity_date:a.date||new Date().toISOString().slice(0,10),name:a.name||'Fietstraining',sport:a.sport||'cycling',distance_km:Number(a.km)||0,duration_seconds:Math.round((Number(a.minutes)||0)*60),avg_hr:Number(a.hr)||null,avg_power:Number(a.power)||null,source:a.source||'manual',external_id:a.external_id||null,notes:a.deleted?DELETED:a.notes||null,extra:a.extra||{}}}
function fromRow(r){const deleted=r.notes===DELETED;return {client_id:r.client_id,date:r.activity_date,name:r.name,km:Number(r.distance_km)||0,minutes:(Number(r.duration_seconds)||0)/60,hr:Number(r.avg_hr)||0,power:Number(r.avg_power)||0,sport:r.sport||'cycling',source:r.source||'manual',external_id:r.external_id||null,notes:deleted?'':r.notes||'',extra:r.extra||{},...(deleted?{deleted:true}:{})}}
// `dirty` = hier verwijderd of teruggezet, maar nog niet doorgegeven aan de cloud.
function setDeleted(a,deleted){a.dirty=true;if(deleted)a.deleted=true;else delete a.deleted}
const visible=list=>list.filter(a=>!a.deleted);

async function sync(client,userId,getLocal,setLocal){
 const table=()=>client.from('activities');
 const read=async()=>{const {data,error}=await table().select('*').eq('user_id',userId).order('activity_date',{ascending:false});if(error)throw error;return data||[]};
 const known=new Set((await read()).map(r=>r.client_id)),local=getLocal();
 const pending=local.filter(a=>!known.has(a.client_id)&&!a.deleted).map(a=>toRow(a,userId));
 if(pending.length){const {error}=await table().upsert(pending,{onConflict:FIELDS});if(error)throw error}
 const sent=new Map();
 for(const a of local.filter(a=>a.dirty&&known.has(a.client_id))){
  const deleted=!!a.deleted,{error}=await table().update({notes:deleted?DELETED:a.notes||null}).eq('user_id',userId).eq('client_id',a.client_id);
  if(error)throw error;sent.set(a.client_id,deleted);
 }
 const rows=(await read()).map(fromRow),ids=new Set(rows.map(a=>a.client_id));
 // Wat tijdens het synchroniseren is toegevoegd of verwijderd, blijft staan tot de volgende ronde.
 const late=new Map(getLocal().filter(a=>a.dirty&&ids.has(a.client_id)?sent.get(a.client_id)!==!!a.deleted:!ids.has(a.client_id)&&!a.deleted).map(a=>[a.client_id,a]));
 const merged=rows.filter(a=>!late.has(a.client_id)).concat([...late.values()]);
 setLocal(merged);
 return merged;
}
root.Cloud={sync,setDeleted,visible};
})(globalThis);
