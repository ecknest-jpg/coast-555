// Draaien: node --test tests/fit_details_test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import {summarise,buckets} from '../fit-details.mjs';
const T0=Date.UTC(2026,11,28,9);
const rec=(s,x={})=>({timestamp:new Date(T0+s*1000),distance:s*8,...x});
const floors={sport:'CYCLING',zone1Floor:90,zone2Floor:110,zone3Floor:130,zone4Floor:150,zone5Floor:165};

test('zonder vermogensmeter geen vermogensgrafiek; 0 watt tijdens een rit blijft 0',()=>{
 const without=summarise({recordMesgs:[rec(0,{heartRate:100}),rec(1,{heartRate:101})]});
 assert.deepEqual(without.metrics.map(m=>m.key),['hr']);
 const withPower=summarise({recordMesgs:[rec(0,{power:200}),rec(1,{power:0})]});
 assert.equal(withPower.points[1].power,0);assert.deepEqual(withPower.metrics.map(m=>m.key),['power']);
});
test('indoor zonder gps heeft geen route; buiten in graden',()=>{
 assert.equal(summarise({recordMesgs:[rec(0),rec(1)]}).route.length,0);
 const [p]=summarise({recordMesgs:[rec(0,{positionLat:2**31/180*51.8,positionLong:2**31/180*5})]}).route;
 assert.ok(Math.abs(p[0]-51.8)<1e-6&&Math.abs(p[1]-5)<1e-6);
});
test('hartslagzones uit het bestand gaan voor eigen berekening',()=>{
 const z=summarise({recordMesgs:[rec(0,{heartRate:100}),rec(1,{heartRate:100})],timeInZoneMesgs:[{referenceMesg:'session',timeInHrZone:[1,2,3],hrZoneHighBoundary:[90,110]}]},[floors]).hrZones;
 assert.deepEqual(z,[{from:0,to:90,seconds:1},{from:90,to:110,seconds:2},{from:110,to:null,seconds:3}]);
});
test('anders berekend uit meetpunten, zonder pauzes mee te tellen',()=>{
 const z=summarise({recordMesgs:[rec(0,{heartRate:80}),rec(10,{heartRate:120}),rec(20,{heartRate:170}),rec(600,{heartRate:170}),rec(605,{heartRate:170})]},[floors]).hrZones;
 assert.deepEqual(z.map(x=>x.seconds),[10,0,10,0,0,5]);
 assert.equal(summarise({recordMesgs:[rec(0),rec(1)]},[floors]).hrZones,null);
});
test('leeg bestand en gaten in de meting',()=>{
 const d=summarise({});assert.deepEqual([d.points,d.laps,d.metrics],[[],[],[]]);assert.deepEqual(buckets([],'hr'),[]);
 const b=buckets(summarise({recordMesgs:[rec(0,{heartRate:100}),rec(100,{heartRate:120})]}).points,'hr',4);
 assert.deepEqual(b.map(x=>x.value),[100,null,null,120]);
});
