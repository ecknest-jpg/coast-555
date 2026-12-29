// Draaien: node --test tests/cloud_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import '../cloud.js';
const {sync,setDeleted,visible}=globalThis.Cloud;

// Nagemaakte Supabase-tabel.
function cloud(){
 const rows=new Map(),c={rows,fail:false};
 c.from=()=>({
  select:()=>({eq:()=>({order:async()=>{const data=[...rows.values()].map(r=>({...r}));return {data}}})}),
  upsert:async list=>{for(const r of list)rows.set(r.client_id,{...rows.get(r.client_id),...r});return {}},
  update:v=>({eq:()=>({eq:async(_,id)=>{if(c.fail)return {error:new Error('offline')};Object.assign(rows.get(id),v);return {}}})}),
 });
 return c;
}
const device=(c,list=[])=>{const d={list};d.sync=()=>sync(c,'u',()=>d.list,l=>{d.list=JSON.parse(JSON.stringify(l))});d.names=()=>visible(d.list).map(a=>a.name).sort();d.get=id=>d.list.find(a=>a.client_id===id);return d};
const ride=id=>({client_id:id,name:id,date:'2026-12-28',km:60,minutes:132,hr:0,power:0});
async function pair(){const c=cloud(),pc=device(c,[ride('a'),ride('b')]),phone=device(c);await pc.sync();await phone.sync();return {c,pc,phone}}

test('verwijderd op pc komt niet terug via de iPhone',async()=>{
 const {pc,phone}=await pair();setDeleted(pc.get('a'),true);
 await pc.sync();await phone.sync();await pc.sync();await phone.sync();
 assert.deepEqual([pc.names(),phone.names()],[['b'],['b']]);
});
test('ongedaan maken werkt op beide apparaten',async()=>{
 const {pc,phone}=await pair();setDeleted(pc.get('a'),true);await pc.sync();await phone.sync();
 setDeleted(pc.get('a'),false);await pc.sync();await phone.sync();
 assert.deepEqual([pc.names(),phone.names()],[['a','b'],['a','b']]);
});
test('verwijderen zonder verbinding wordt later alsnog doorgegeven',async()=>{
 const {c,pc,phone}=await pair();setDeleted(pc.get('a'),true);c.fail=true;
 await assert.rejects(pc.sync());assert.deepEqual(pc.names(),['b']);
 c.fail=false;await pc.sync();await phone.sync();assert.deepEqual(phone.names(),['b']);
});
test('opnieuw ophalen uit Garmin zet een verwijderde rit niet terug',async()=>{
 const {c,pc}=await pair();setDeleted(pc.get('a'),true);await pc.sync();
 const {notes,...garminRow}=c.rows.get('a');await c.from().upsert([{...garminRow,name:'a nieuw'}]);
 await pc.sync();assert.deepEqual(pc.names(),['b']);
});
test('wijzigingen tijdens het synchroniseren gaan niet verloren',async()=>{
 const {c,pc}=await pair();
 const orig=c.from;let n=0;
 c.from=()=>{if(++n===2){setDeleted(pc.get('a'),true);pc.list.push(ride('c'))}return orig()};
 await pc.sync();assert.deepEqual(pc.names(),['b','c']);
 await pc.sync();assert.equal(c.rows.get('a').notes,'__verwijderd__');assert.ok(c.rows.has('c'));
});
test('nooit gesynchroniseerde rit die verwijderd is, wordt niet geüpload',async()=>{
 const c=cloud(),pc=device(c,[ride('a')]);setDeleted(pc.get('a'),true);await pc.sync();
 assert.equal(c.rows.size,0);assert.deepEqual(pc.list,[]);
});
