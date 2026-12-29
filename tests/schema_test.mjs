// Draaien: node --test tests/schema_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import '../schema.js';
const {Schema}=globalThis;
const schema=JSON.parse(readFileSync(new URL('../schema.json',import.meta.url)));

test('aftellen klopt, ook laat op de avond en over de zomertijd heen',()=>{
 assert.equal(Schema.today(new Date(2026,11,29,23,59)),'2026-12-29');
 assert.equal(Schema.status(schema,'2026-12-29').days,165);
 assert.equal(Schema.daysBetween('2027-03-27','2027-03-29'),2);
 assert.equal(Schema.status(schema,'2027-06-12').days,0);
});
test('trainingsdag, rustdag en volgende training',()=>{
 assert.equal(Schema.status(schema,'2026-12-29').training.kind,'rustig');
 const rest=Schema.status(schema,'2026-12-30');
 assert.equal(rest.training,null);assert.equal(rest.next.date,'2026-12-31');
 assert.equal(Schema.status(schema,'2027-01-03').next.date,'2027-01-05'); // over de weekgrens
});
test('mijlpaal telt op de dag zelf nog mee en daarna de volgende',()=>{
 assert.equal(Schema.status(schema,'2027-02-06').milestone.km,100);
 assert.equal(Schema.status(schema,'2027-02-07').milestone.km,150);
});
test('na de tocht is er geen training of week meer',()=>{
 const s=Schema.status(schema,'2027-06-20');
 assert.deepEqual([s.training,s.next,s.week,s.milestone],[null,null,null,null]);
});
test('schema.json is geldig: weken sluiten aan, datums vallen in hun week, soorten bestaan',()=>{
 schema.weeks.forEach((w,i)=>{
  assert.equal(w.week,i+1);
  if(i)assert.equal(Schema.daysBetween(schema.weeks[i-1].start,w.start),7);
  let last='';
  for(const t of w.trainings){
   const d=Schema.daysBetween(w.start,t.date);
   assert.ok(d>=0&&d<7,t.date);assert.ok(t.date>last,t.date);last=t.date;
   assert.ok(schema.kinds[t.kind],t.kind);assert.ok(t.minutes>0||t.kind==='tocht',t.date);
  }
 });
 assert.equal(schema.weeks.at(-1).trainings.at(-1).date,schema.event.date);
});
test('duur in gewone taal',()=>{assert.deepEqual([45,60,150].map(Schema.duration),['45 min','1 uur','2 u 30 min'])});
