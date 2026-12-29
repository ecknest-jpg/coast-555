// Bepaalt welke activiteiten meetellen in fietstotalen en weekadvies. Er wordt niets verwijderd.
// Gebruikt door index.html en dashboard.html.
(function(root){
const MIN_MINUTES=5; // kortere Garmin-opnames zijn valse starts of losse fragmenten
const similar=(a,b)=>Math.abs(a-b)<=0.1*Math.max(a,b);
const isGarmin=a=>a.source==='garmin';
const isRide=a=>!a.sport||a.sport==='cycling';
const isFragment=a=>isRide(a)&&a.minutes<MIN_MINUTES;
const start=a=>{const t=a.extra&&a.extra.startTimeLocal;return typeof t==='string'?Date.parse(t.replace(' ','T')+'Z'):NaN};
// Zelfde regel als looksSame in supabase/functions/garmin-sync/index.ts.
function sameRide(a,b){
 if(a.date!==b.date)return false;
 if(Math.abs(start(a)-start(b))>30*60000)return false; // NaN (tijd onbekend) valt hier niet onder
 return similar(a.minutes,b.minutes)&&(!a.km||!b.km||similar(a.km,b.km));
}
const richness=a=>(a.power>0?2:0)+(a.hr>0?1:0);
// Geeft per activiteit '' (telt mee) of de reden waarom die niet meetelt.
function rideStatus(activities){
 const status=new Map(activities.map(a=>[a,isRide(a)?'':'geen fietsrit'])),kept=[];
 const rides=activities.filter(a=>{if(!isRide(a))return false;if(isGarmin(a)&&isFragment(a)){status.set(a,'te kort');return false}return true});
 // Garmin gaat voor handmatig/CSV; bij twee Garmin-opnames wint die met de meeste metingen.
 rides.sort((a,b)=>isGarmin(b)-isGarmin(a)||richness(b)-richness(a));
 for(const ride of rides){
  // Twee eigen invoeren vergelijken we niet: zonder Garmin weten we niet of het dezelfde rit is.
  if(kept.some(k=>isGarmin(k)&&sameRide(k,ride)))status.set(ride,'dubbel');else kept.push(ride);
 }
 return status;
}
root.Rides={rideStatus,isFragment};
})(globalThis);
