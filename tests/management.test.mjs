import test from 'node:test';
import assert from 'node:assert/strict';
import {collectNotices} from '../haushaltsdashboard/app/public/notices.mjs';
import {bookingEdit,isReview,isOther,matchesSearch} from '../haushaltsdashboard/app/public/booking-tools.mjs';

const report={today:'2026-11-18',available:50,budget:{remaining:100,incomeKnown:true},balance:{date:'2026-11-18'}};
const state={bookings:[]};

test('a complete month without actionable issues has no notices',()=>{
  assert.deepEqual(collectNotices(report,state,[]),[]);
});
test('all exceeded categories appear once and the 80 percent threshold includes scheduled amounts',()=>{
  const limits=[
    {category:'A',target:100,remaining:20,scheduled:10,over:0},
    {category:'B',target:100,remaining:20.01,over:0},
    {category:'C',target:100,remaining:0,over:1},
    {category:'D',target:100,remaining:0,over:2}
  ];
  const items=collectNotices(report,state,limits);
  assert.deepEqual(items.map(i=>[i.key,i.level]),[['C',1],['D',1],['A',2]]);
});
test('a deficit is urgent and not confused with an exhausted monthly budget',()=>{
  const items=collectNotices({...report,available:-10,freeUntil:'2026-11-30',budget:{remaining:-15,incomeKnown:true}},state,[]);
  assert.deepEqual(items.map(i=>i.key),['forecast-free','month-room-remaining']);
  assert.ok(items.every(i=>i.level===0));
});
test('bank attention has a seven-day expiry window, separates duplicate reviews and never displays raw errors',()=>{
  const now=Date.parse('2026-11-18T12:00Z');
  const get=validUntil=>collectNotices(report,state,[],{validUntil},now);
  assert.equal(get('2026-11-25T12:00:01Z').length,0);
  assert.equal(get('2026-11-25T12:00Z')[0].level,1);
  assert.equal(get('2026-11-18T12:00Z')[0].level,0);
  const items=collectNotices(report,{...state,bankReview:[{},{}]},[],{failed:true,lastError:'do not display'},now);
  assert.deepEqual(items.map(i=>i.key),['message','review-count']);
  assert.equal(items[1].value,'2');
  assert.ok(!JSON.stringify(items).includes('do not display'));
});
test('contracts use existing cancellation deadlines and skip closed or terminated agreements',()=>{
  const active={status:'active',deadline:'2026-11-22',name:'Internet'};
  const contracts=[active,{...active,status:'ended'},{...active,status:'cancelled'},{...active,deadline:'2026-12-24'}];
  const items=collectNotices(report,{...state,contracts},[]);
  assert.equal(items.length,1);
  assert.equal(items[0].level,0);
  assert.equal(items[0].key,'Internet');
});
test('booking filters use the same criteria as the notifications',()=>{
  const bookings=[{reviewReason:'A'},{reviewReason:'B',reviewed:true,category:'Abos'},
    {category:'Sonstiges',splits:[{},{}]},{category:'Sonstiges',refund:{}},{category:'Sonstiges'}];
  assert.equal(bookings.filter(isOther).length,2);
  assert.equal(bookings.filter(isReview).length,1);
  const items=collectNotices(report,{bookings},[]);
  assert.deepEqual(items.map(i=>[i.key,i.value]),[['review','1'],['other','2']]);
});
test('search supports German amounts with optional sign, payee, notes and split categories',()=>{
  const b={amount:-1234.56,payee:'Müller',note:'Test',splits:[{category:'Freizeit'}]};
  for(const query of ['1234,56','1.234,56 €','-1234,56','MÜLLER','test','frei'])assert.ok(matchesSearch(b,query),query);
  for(const query of ['+1234,56','1234,57'])assert.ok(!matchesSearch(b,query),query);
});
test('batch undo restores missing fields exactly and preserves other fields',()=>{
  const rows=[{category:'A',categoryManual:false},{category:'B'}];
  const undo=bookingEdit(rows,rows.map((_,index)=>({index,patch:{category:'C',categoryManual:true}})));
  rows[1].note='untouched';
  assert.ok(undo(rows));
  assert.deepEqual(rows,[{category:'A',categoryManual:false},{category:'B',note:'untouched'}]);
});
test('undo refuses an entire stale batch, even when only one item has changed',()=>{
  const rows=[{category:'A'},{category:'B'}];
  const undo=bookingEdit(rows,rows.map((_,index)=>({index,patch:{category:'C'}})));
  assert.equal(undo(structuredClone(rows)),false);
  rows[1].category='D';
  assert.equal(undo(rows),false);
  assert.deepEqual(rows,[{category:'C'},{category:'D'}]);
});
