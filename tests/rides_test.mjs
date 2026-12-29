// Draaien: node --test tests/rides_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import '../rides.js';
const garmin=(date,minutes,km,x={})=>({date,minutes,km,hr:0,power:0,sport:'cycling',source:'garmin',...x});
const manual=(date,minutes,km,x={})=>({...garmin(date,minutes,km,x),source:'manual'});
const at=t=>({extra:{startTimeLocal:'2026-12-27 '+t}});
const status=list=>{const s=globalThis.Rides.rideStatus(list);return list.map(a=>s.get(a))};

test('handmatige rit telt niet naast dezelfde Garmin-rit, ongeacht volgorde',()=>{
 const g=garmin('2026-12-28',132,60.1),m=manual('2026-12-28',130,60);
 assert.deepEqual(status([m,g]),['dubbel','']);
 assert.deepEqual(status([g,m]),['','dubbel']);
});
test('zonder Garmin-rit blijft eigen invoer altijd tellen',()=>{
 assert.deepEqual(status([manual('2026-12-28',60,20),manual('2026-12-28',60,20)]),['','']);
});
test('andere dag, afstand of duur is een andere rit',()=>{
 assert.deepEqual(status([garmin('2026-12-28',132,60),manual('2026-12-27',132,60),manual('2026-12-28',132,40),manual('2026-12-28',60,60)]),['','','','']);
});
test('twee Garmins: de opname met de meeste metingen telt',()=>{
 assert.deepEqual(status([garmin('2026-12-27',120,60,at('10:00:00')),garmin('2026-12-27',121,60,{...at('10:01:00'),hr:120,power:150})]),['dubbel','']);
});
test('heen en terug op andere tijden tellen allebei',()=>{
 assert.deepEqual(status([garmin('2026-12-27',60,25,at('08:00:00')),garmin('2026-12-27',60,25,at('17:00:00'))]),['','']);
});
test('korte Garmin-fragmenten tellen niet, wandelingen zijn geen rit',()=>{
 assert.deepEqual(status([garmin('2026-12-27',1,.2),garmin('2026-12-27',2,.9),garmin('2026-12-27',122,66),garmin('2026-12-27',72,5.9,{sport:'hiking'}),garmin('2026-12-26',5,2)]),
  ['te kort','te kort','','geen fietsrit','']);
});
test('oude invoer zonder sport of herkomst telt mee',()=>{
 assert.deepEqual(status([{date:'2026-12-20',km:30,minutes:70}]),['']);
});
