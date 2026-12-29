// Leest het trainingsschema uit schema.json en bepaalt wat er op een dag op het programma staat.
// Datums zijn 'JJJJ-MM-DD'. Er wordt in kalenderdagen gerekend, zodat de zomertijd niets verschuift.
(function(root){
const DAY=86400000;
const num=iso=>Date.parse(iso+'T00:00:00Z')/DAY;
const today=(now=new Date())=>[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
const daysBetween=(from,to)=>num(to)-num(from);
const label=(iso,options)=>new Intl.DateTimeFormat('nl-NL',{timeZone:'UTC',...options}).format(new Date(num(iso)*DAY));
function duration(minutes){const h=Math.floor(minutes/60),m=minutes%60;return !h?m+' min':m?h+' u '+m+' min':h+' uur'}
function status(schema,date){
 const all=schema.weeks.flatMap(w=>w.trainings);
 return {
  days:daysBetween(date,schema.event.date),
  training:all.find(t=>t.date===date)||null,
  next:all.find(t=>t.date>date)||null,
  milestone:all.find(t=>t.date>=date&&t.milestone)||null,
  week:schema.weeks.find(w=>{const d=daysBetween(w.start,date);return d>=0&&d<7})||null,
 };
}
root.Schema={today,daysBetween,label,duration,status};
})(globalThis);
