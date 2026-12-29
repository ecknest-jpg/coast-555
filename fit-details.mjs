// Vertaalt een gedecodeerd FIT-bestand naar wat het detailscherm toont. Geen netwerk, geen scherm.
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const first=(...values)=>values.map(num).find(v=>v!==null)??null;
const degrees=v=>num(v)===null?null:v*180/2**31;
const seconds=d=>d instanceof Date?d.getTime()/1000:null;

// Vermogen van 0 watt binnen een rit is echt (uitrollen); een veld dat overal ontbreekt of 0 is niet.
export const METRICS=[
 {key:'hr',label:'Hartslag',unit:'bpm',read:r=>num(r.heartRate)||null},
 {key:'power',label:'Vermogen',unit:'W',read:r=>num(r.power)},
 {key:'speed',label:'Snelheid',unit:'km/u',digits:1,read:r=>{const v=first(r.enhancedSpeed,r.speed);return v===null?null:v*3.6}},
 {key:'cadence',label:'Cadans',unit:'per min',read:r=>num(r.cadence)},
 {key:'altitude',label:'Hoogte',unit:'m',read:r=>first(r.enhancedAltitude,r.altitude)},
 {key:'temperature',label:'Temperatuur',unit:'°C',read:r=>num(r.temperature)},
];

function lap(l){return {
 seconds:first(l.totalTimerTime,l.totalElapsedTime),km:num(l.totalDistance)===null?null:l.totalDistance/1000,
 speed:first(l.enhancedAvgSpeed,l.avgSpeed)===null?null:first(l.enhancedAvgSpeed,l.avgSpeed)*3.6,
 hr:num(l.avgHeartRate)||null,maxHr:num(l.maxHeartRate)||null,power:num(l.avgPower),normalizedPower:num(l.normalizedPower),
 cadence:num(l.avgCadence),ascent:num(l.totalAscent)}}

// Garmin geeft bovengrenzen; de eerste tijd is alles onder zone 1.
function zonesFromFile(times,highs){
 if(!Array.isArray(times)||!Array.isArray(highs)||!times.some(t=>t>0))return null;
 return highs.map((high,i)=>({from:i?highs[i-1]:0,to:high,seconds:num(times[i])||0})).concat(times.length>highs.length?[{from:highs.at(-1),to:null,seconds:num(times[highs.length])||0}]:[]);
}
function zonesFromRecords(points,setting){
 const floors=[1,2,3,4,5].map(n=>num(setting&&setting['zone'+n+'Floor']));
 if(floors.some(f=>f===null)||!points.some(p=>p.hr))return null;
 const zones=[0,...floors].map((from,i,all)=>({from,to:all[i+1]??null,seconds:0}));
 points.forEach((p,i)=>{const next=points[i+1];if(!p.hr||!next)return;const gap=next.t-p.t;if(gap>0&&gap<=30)zones[Math.max(0,zones.findLastIndex(z=>p.hr>=z.from))].seconds+=gap});
 return zones;
}

export function summarise(messages,heartRateZones=[]){
 const records=(messages.recordMesgs||[]).filter(r=>r.timestamp instanceof Date);
 const start=records.length?seconds(records[0].timestamp):0;
 const points=records.map(r=>{const p={t:seconds(r.timestamp)-start,km:num(r.distance)===null?null:r.distance/1000};for(const m of METRICS)p[m.key]=m.read(r);
  p.lat=degrees(r.positionLat);p.lon=degrees(r.positionLong);return p});
 const metrics=METRICS.filter(m=>points.some(p=>p[m.key])).map(({key,label,unit,digits=0})=>({key,label,unit,digits}));
 const zoneMesg=(messages.timeInZoneMesgs||[]).find(z=>z.referenceMesg==='session')||{};
 const sport=heartRateZones.find(z=>z.sport==='CYCLING')||heartRateZones.find(z=>z.sport==='DEFAULT')||heartRateZones[0];
 return {
  points,metrics,laps:(messages.lapMesgs||[]).map(lap),
  route:points.filter(p=>p.lat!==null&&p.lon!==null&&(p.lat||p.lon)).map(p=>[p.lat,p.lon]),
  hrZones:zonesFromFile(zoneMesg.timeInHrZone,zoneMesg.hrZoneHighBoundary)||zonesFromRecords(points,sport),
  powerZones:zonesFromFile(zoneMesg.timeInPowerZone,zoneMesg.powerZoneHighBoundary),
 };
}

// Gemiddelde per tijdvak, zodat een lange rit een leesbare lijn wordt. Lege vakken blijven leeg.
export function buckets(points,key,count=240){
 const end=points.at(-1)?.t||0;if(!end)return [];
 const out=Array.from({length:count},(_,i)=>({t:(i+.5)*end/count,sum:0,n:0,km:null}));
 for(const p of points){const b=out[Math.min(count-1,Math.floor(p.t/end*count))];if(p.km!==null)b.km=p.km;if(p[key]!==null){b.sum+=p[key];b.n++}}
 return out.map(b=>({t:b.t,km:b.km,value:b.n?b.sum/b.n:null}));
}
