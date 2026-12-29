// Detailscherm van één Garmin-activiteit. Haalt gegevens op via de Supabase-functie en leest het
// originele FIT-bestand in de browser, omdat Garmin rondes en meetpunten alleen daarin vrijgeeft.
import {summarise,buckets} from './fit-details.mjs';
const CDN='https://cdn.jsdelivr.net/npm/',CACHE='garmin-details';
const cacheKey=id=>new URL('./garmin-details/'+id,location.href).href;
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const n=(v,d=0)=>Number(v).toLocaleString('nl-NL',{maximumFractionDigits:d,minimumFractionDigits:d});
const has=v=>typeof v==='number'&&Number.isFinite(v);
function time(s){s=Math.round(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),r=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+r:m+':'+r}

async function load(client,id){
 const cache=await globalThis.caches?.open(CACHE).catch(()=>null),hit=await cache?.match(cacheKey(id));
 if(hit)return hit.json();
 const {data,error}=await client.functions.invoke('garmin-sync',{body:{activityId:String(id)}});
 if(error){const body=error.context instanceof Response?await error.context.json().catch(()=>null):null;throw new Error(body?.error||'De Garmin-functie is niet bereikbaar.')}
 if(!data?.summary)throw new Error('De Garmin-functie in Supabase is nog de oude versie. Zet daar eerst de nieuwe code neer.');
 // Zonder bestand niet bewaren: dan probeert de app het een volgende keer opnieuw.
 if(data.file)await cache?.put(cacheKey(id),new Response(JSON.stringify(data))).catch(()=>{});
 return data;
}
export const clearCache=()=>globalThis.caches?.delete(CACHE);

async function readFile(base64){
 const [{unzipSync},{Decoder,Stream}]=await Promise.all([import(CDN+'fflate@0.8.4/esm/browser.js'),import(CDN+'@garmin/fitsdk@21.223.0/src/index.js')]);
 const files=unzipSync(Uint8Array.from(atob(base64),c=>c.charCodeAt(0))),name=Object.keys(files).find(f=>/\.fit$/i.test(f));
 if(!name)return null;
 return new Decoder(Stream.fromByteArray(files[name])).read().messages;
}

const STATS=[
 ['Afstand',s=>has(s.distance)&&n(s.distance/1000,1)+' km'],['Tijd',s=>has(s.duration)&&time(s.duration)],['Bewegingstijd',s=>has(s.movingDuration)&&time(s.movingDuration)],['Totale tijd',s=>has(s.elapsedDuration)&&time(s.elapsedDuration)],
 ['Gem. snelheid',s=>has(s.averageSpeed)&&n(s.averageSpeed*3.6,1)+' km/u'],['Max. snelheid',s=>has(s.maxSpeed)&&n(s.maxSpeed*3.6,1)+' km/u'],
 ['Hoogtemeters',s=>has(s.elevationGain)&&n(s.elevationGain)+' m'],['Hoogste punt',s=>has(s.maxElevation)&&n(s.maxElevation)+' m'],
 ['Gem. hartslag',s=>s.averageHR>0&&n(s.averageHR)+' bpm'],['Max. hartslag',s=>s.maxHR>0&&n(s.maxHR)+' bpm'],
 ['Gem. vermogen',s=>s.averagePower>0&&n(s.averagePower)+' W'],['Genormaliseerd vermogen',s=>s.normalizedPower>0&&n(s.normalizedPower)+' W'],['Max. vermogen',s=>s.maxPower>0&&n(s.maxPower)+' W'],['Beste 20 minuten',s=>s.maxPowerTwentyMinutes>0&&n(s.maxPowerTwentyMinutes)+' W'],
 ['Intensiteit (IF)',s=>s.intensityFactor>0&&n(s.intensityFactor,2)],['Trainingsstress (TSS)',s=>s.trainingStressScore>0&&n(s.trainingStressScore)],['FTP in Garmin',s=>s.functionalThresholdPower>0&&n(s.functionalThresholdPower)+' W'],['Arbeid',s=>s.totalWork>0&&n(s.totalWork)+' kJ'],
 ['Balans links / rechts',s=>s.leftBalance>0&&s.rightBalance>0&&n(s.leftBalance)+' / '+n(s.rightBalance)+' %'],
 ['Gem. cadans',s=>s.averageBikeCadence>0&&n(s.averageBikeCadence)+' per min'],['Max. cadans',s=>s.maxBikeCadence>0&&n(s.maxBikeCadence)+' per min'],
 ['Calorieën',s=>s.calories>0&&n(s.calories)+' kcal'],['Gem. temperatuur',s=>has(s.averageTemperature)&&n(s.averageTemperature)+' °C'],['Ademhaling',s=>s.avgRespirationRate>0&&n(s.avgRespirationRate)+' per min'],['Geschat zweetverlies',s=>s.waterEstimated>0&&n(s.waterEstimated)+' ml'],
 ['Trainingsbelasting',s=>s.activityTrainingLoad>0&&n(s.activityTrainingLoad)],['Aeroob effect',s=>s.trainingEffect>0&&n(s.trainingEffect,1)+' van 5'],['Anaeroob effect',s=>s.anaerobicTrainingEffect>0&&n(s.anaerobicTrainingEffect,1)+' van 5'],
];
const card=(title,body)=>'<div class="section"><h2>'+title+'</h2></div><div class="card">'+body+'</div>';

const W=340,H=96;
function chart(d,m,i){
 const all=buckets(d.points,m.key),values=all.map(b=>b.value).filter(v=>v!==null),low=Math.min(...values),lo=['hr','altitude','temperature'].includes(m.key)?low:0,hi=Math.max(...values),span=hi-lo||1;
 const x=k=>k/(all.length-1)*W,y=v=>H-4-(v-lo)/span*(H-8);let path='',pen=false;
 all.forEach((b,k)=>{if(b.value===null){pen=false;return}path+=(pen?'L':'M')+x(k).toFixed(1)+' '+y(b.value).toFixed(1);pen=true});
 m.buckets=all;m.y=y;
 return '<div class="card plot" data-plot="'+i+'"><div class="plothead"><b>'+m.label+'</b><span data-read>'+n(low,m.digits)+' tot '+n(hi,m.digits)+' '+m.unit+'</span></div><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="'+m.label+' tijdens de activiteit, van '+n(low,m.digits)+' tot '+n(hi,m.digits)+' '+m.unit+'"><line x1="0" x2="'+W+'" y1="'+(H-1)+'" y2="'+(H-1)+'" stroke="var(--line)" vector-effect="non-scaling-stroke"/><path d="'+path+'" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><line data-cross y1="0" y2="'+H+'" stroke="var(--muted)" vector-effect="non-scaling-stroke" visibility="hidden"/></svg></div>';
}
// Eén vinger of muis over een grafiek toont in alle grafieken de waarde op hetzelfde moment.
function hover(box,d){
 const plots=[...box.querySelectorAll('[data-plot]')].map(el=>({el,m:d.metrics[el.dataset.plot],read:el.querySelector('[data-read]'),cross:el.querySelector('[data-cross]')}));
 plots.forEach(p=>p.rest=p.read.textContent);
 const move=e=>{const r=e.currentTarget.getBoundingClientRect(),k=Math.max(0,Math.min(239,Math.round((e.clientX-r.left)/r.width*239)));
  for(const p of plots){const b=p.m.buckets[k];p.cross.setAttribute('x1',k/239*W);p.cross.setAttribute('x2',k/239*W);p.cross.setAttribute('visibility','visible');p.read.textContent=(b.value===null?'geen meting':n(b.value,p.m.digits)+' '+p.m.unit)+' · '+time(b.t)+(b.km===null?'':' · '+n(b.km,1)+' km')}};
 const leave=()=>plots.forEach(p=>{p.read.textContent=p.rest;p.cross.setAttribute('visibility','hidden')});
 plots.forEach(p=>{const s=p.el.querySelector('svg');s.addEventListener('pointermove',move);s.addEventListener('pointerdown',move);s.addEventListener('pointerleave',leave)});
}
function zones(list,unit){
 const total=list.reduce((s,z)=>s+z.seconds,0)||1;
 return list.map((z,i)=>'<div class="zonerow"><span>'+(i?'Zone '+i:'Onder zone 1')+'<br><small>'+(z.to===null?'vanaf '+n(z.from):n(z.from)+' tot '+n(z.to))+' '+unit+'</small></span><i><b style="width:'+(z.seconds/total*100).toFixed(1)+'%"></b></i><span>'+time(z.seconds)+'<br><small>'+n(z.seconds/total*100)+'%</small></span></div>').join('');
}
function laps(list){
 const cols=[['Tijd',l=>has(l.seconds)&&time(l.seconds)],['Km',l=>has(l.km)&&n(l.km,2)],['Km/u',l=>has(l.speed)&&n(l.speed,1)],['Hartslag',l=>l.hr&&n(l.hr)],['Watt',l=>has(l.power)&&n(l.power)],['Cadans',l=>l.cadence&&n(l.cadence)],['Stijging',l=>has(l.ascent)&&n(l.ascent)+' m']].filter(([,f])=>list.some(l=>f(l)));
 return '<div class="lapwrap"><table><thead><tr><th>Ronde</th>'+cols.map(c=>'<th>'+c[0]+'</th>').join('')+'</tr></thead><tbody>'+list.map((l,i)=>'<tr><td>'+(i+1)+'</td>'+cols.map(c=>'<td>'+(c[1](l)||'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
}
const thin=(list,max)=>{const step=Math.ceil(list.length/max);return list.filter((_,i)=>i%step===0||i===list.length-1)};
function outline(route){
 const k=Math.cos(route[0][0]*Math.PI/180),xs=route.map(p=>p[1]*k),ys=route.map(p=>-p[0]),x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0||1e-6,h=Math.max(...ys)-y0||1e-6,s=Math.min(320/w,200/h),at=i=>((xs[i]-x0)*s+10+(320-w*s)/2).toFixed(1)+' '+((ys[i]-y0)*s+10+(200-h*s)/2).toFixed(1),end=(i,fill)=>{const [x,y]=at(i).split(' ');return '<circle cx="'+x+'" cy="'+y+'" r="5" fill="'+fill+'" stroke="var(--panel)" stroke-width="2"/>'};
 return '<svg viewBox="0 0 340 220" role="img" aria-label="Vorm van de route"><path d="M'+route.map((_,i)=>at(i)).join('L')+'" fill="none" stroke="var(--blue)" stroke-width="2" stroke-linejoin="round"/>'+end(0,'var(--lime)')+end(route.length-1,'var(--text)')+'</svg>';
}
async function streetMap(box,route){
 const css=document.createElement('link');css.rel='stylesheet';css.href=CDN+'leaflet@1.9.4/dist/leaflet.css';document.head.append(css);
 await import(CDN+'leaflet@1.9.4/dist/leaflet.js');
 box.innerHTML='<div style="height:300px;border-radius:10px"></div>';
 const map=L.map(box.firstChild);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap-bijdragers'}).addTo(map);
 map.fitBounds(L.polyline(route,{color:'#0b5cad',weight:4}).addTo(map).getBounds(),{padding:[15,15]});
}

let dialog,current=0;
export async function open(client,a){
 if(!dialog){dialog=document.createElement('dialog');dialog.className='detail';document.body.append(dialog)}
 const turn=++current;
 dialog.innerHTML='<div class="detailtop"><div><b>'+esc(a.name)+'</b><br><small>'+esc(a.date)+'</small></div><button class="secondary" type="button" data-close>Sluiten</button></div><div data-body><p class="note" aria-live="polite">Details worden opgehaald bij Garmin…</p></div>';
 dialog.querySelector('[data-close]').onclick=()=>dialog.close();
 if(!dialog.open)dialog.showModal();
 const box=dialog.querySelector('[data-body]');
 try{
  const data=await load(client,a.external_id);
  let d=null,problem=data.file?'':'Garmin gaf het originele bestand niet door. Grafieken, rondes en kaart ontbreken daarom.';
  if(data.file)try{const messages=await readFile(data.file);if(messages)d=summarise(messages,data.heartRateZones);else problem='Het originele bestand is geen FIT-bestand. Grafieken, rondes en kaart ontbreken daarom.'}catch(e){console.error(e);problem='Het originele bestand kon niet worden gelezen. Grafieken, rondes en kaart ontbreken daarom.'}
  if(turn!==current)return;
  const stats=STATS.map(([label,f])=>[label,f(data.summary)]).filter(s=>s[1]);
  let html=(data.location||data.description||data.personalRecord?'<p class="note">'+[data.location,data.description,data.personalRecord&&'Persoonlijk record'].filter(Boolean).map(esc).join(' · ')+'</p>':'')
   +'<div class="grid statgrid">'+stats.map(s=>'<div class="tile"><small>'+s[0]+'</small><div class="metric">'+s[1]+'</div></div>').join('')+'</div>';
  if(problem)html+='<p class="note">'+problem+'</p>';
  if(d){
   if(d.route.length>1)html+=card('Route','<div data-map>'+outline(thin(d.route,600))+'</div><p class="note">Groen is de start. Voor de landkaart ziet OpenStreetMap welk gebied je opent.</p><button class="secondary" type="button" data-street>Toon op landkaart</button>');
   if(d.metrics.length)html+='<div class="section"><h2>Verloop</h2><small>SLEEP VOOR WAARDEN</small></div>'+d.metrics.map((m,i)=>chart(d,m,i)).join('');
   if(d.hrZones)html+=card('Tijd per hartslagzone',zones(d.hrZones,'bpm'));
   if(d.powerZones)html+=card('Tijd per vermogenszone',zones(d.powerZones,'W'));
   if(d.laps.length)html+=card('Rondes',laps(d.laps));
  }
  const steps=data.workouts.map(w=>w.workoutName).filter(Boolean);
  if(steps.length)html+=card('Gevolgde training','<p class="note">'+steps.map(esc).join('<br>')+'</p>');
  if(data.sensors.length)html+=card('Sensoren','<p class="note">'+data.sensors.map(esc).join('<br>')+'</p>');
  box.innerHTML=html;
  if(d){hover(box,d);const street=box.querySelector('[data-street]');if(street)street.onclick=async()=>{street.disabled=true;try{await streetMap(box.querySelector('[data-map]'),thin(d.route,3000));street.remove()}catch(e){console.error(e);street.disabled=false;street.textContent='Landkaart laden mislukt. Opnieuw proberen'}}}
 }catch(e){if(turn===current)box.innerHTML='<p class="note">Niet gelukt: '+esc(e.message||e)+'</p>'}
}
