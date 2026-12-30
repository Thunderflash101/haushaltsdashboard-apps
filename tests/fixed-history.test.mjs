import test from 'node:test';
import assert from 'node:assert/strict';
import {fixedHistory,selectHistory,possiblePairs,planFixedMonth} from '../haushaltsdashboard/app/public/fixed-history.mjs';

const today='2026-11-25',payee='Gemeinde Beispiel';
const fixed={name:'Kindergarten',category:'Betreuung',monthly:280,rhythm:'monatlich',status:'Ja',matchKeyword:payee};
const contract={id:'kita',name:'Kindergarten',provider:payee,category:fixed.category,amount:280,cycleMonths:1,anchorMonth:1,dueDay:10,status:'active',matchKeyword:payee};
const debit=(extra={})=>({date:'10.11.2026',amount:-280,category:fixed.category,payee,purpose:'Kita',fixed:'Ja',...extra});
const state=bookings=>({bookings,contracts:[contract],fixed:[fixed]});

test('same-day debits retain distinct indices, direct links beat generic matching, preview is read only',()=>{
  const s=state([debit({fixedIndex:0}),debit({contractId:'kita'}),debit({fixedIndex:0,amount:-290,assignmentAuto:true}),
    debit({date:'07.10.2026',amount:-220,fixedIndex:0}),debit({amount:100})]);
  const before=structuredClone(s),h=fixedHistory(s,{today});
  assert.equal(h.pairs.length,1);
  assert.deepEqual(selectHistory(h,{keys:['fixed:0']}).rows.map(r=>r.index),[0,2,3]);
  assert.deepEqual(selectHistory(h,{keys:['kita']}).rows.map(r=>r.index),[1]);
  assert.equal(selectHistory(h,{month:'2026-11'}).total,85000);
  assert.equal(selectHistory(h,{query:'290,00'}).total,29000);
  assert.equal(selectHistory(h,{query:'kinderGarten'}).total,107000);
  assert.deepEqual(s,before);
});

test('a legacy match in both histories counts once, including split bookings',()=>{
  const s=state([debit(),debit({date:'10.10.2026',amount:-350,splits:[
    {category:'Betreuung',amount:280,kind:'expense',fixed:'Ja'},
    {category:'Einkauf',amount:70,kind:'expense',fixed:'Nein'}]})]);
  const h=fixedHistory(s,{today});
  const result=selectHistory(h,{keys:['fixed:0','kita']});
  assert.equal(result.rows.length,2);
  assert.equal(result.total,56000);
  assert.equal(result.rows[0].parts[0].owners.size,2);
  assert.equal(result.rows[1].cents,28000);
  assert.equal(selectHistory(h,{keys:['fixed:0']}).total,56000);
  assert.equal(selectHistory(h,{keys:['kita']}).total,56000);
});

test('an existing replacement collapses the older fixed reference into the contract',()=>{
  const s=state([debit({fixedIndex:0}),debit({contractId:'kita'})]);
  s.contracts=[{...contract,linkedFixedIndex:0}];
  const h=fixedHistory(s,{today});
  assert.equal(h.pairs.length,0);assert.equal(h.plans.size,1);
  assert.equal(selectHistory(h,{keys:['kita']}).total,56000);
});

test('scope preserves original row indices, unresolved fixed costs have their own filter',()=>{
  const s=state([debit({account:'OTHER'}),debit({account:'A',contractId:'kita'}),
    debit({assignmentPending:true,fixed:'Nein'}),debit({category:'Andere',fixed:'Möglich'}),
    debit({category:'Ausgehen',fixed:'Nein'})]);
  const h=fixedHistory(s,{today,account:'A'});
  assert.deepEqual(h.rows.map(r=>r.index),[1,2,3]);
  assert.deepEqual(selectHistory(h,{unassigned:true}).rows.map(r=>r.index),[2,3]);
  assert.equal(selectHistory(h,{month:'2025-01'}).total,0);
});

test('separate municipal services do not produce a duplicate warning or a payment on the wrong plan',()=>{
  const tax={...contract,id:'tax',name:'Grundsteuer',amount:210,cycleMonths:3,anchorMonth:2};
  const s={fixed:[fixed],contracts:[tax],bookings:[debit(),debit({purpose:'Grundsteuer',amount:-210})]};
  assert.deepEqual(possiblePairs(s,today),[]);
  const h=fixedHistory(s,{today});
  assert.equal(selectHistory(h,{keys:['tax']}).total,21000);
  assert.equal(selectHistory(h,{keys:['fixed:0']}).total,28000);
  assert.equal(planFixedMonth([{...fixed,fixedIndex:0}],s.bookings,'2026-11').rows[0].bookingIndex,0);
});

test('all months, irregular dates and inactive items keep explicit history without adding hidden contracts',()=>{
  const s=state(Array.from({length:85},(_,i)=>debit({fixedIndex:0,amount:-100-i})));
  s.fixed=[{...fixed,status:'Nein'}];
  s.contracts=[{...contract,showInFixed:false}];
  s.bookings.push(debit({contractId:'kita'}));
  const h=fixedHistory(s,{today});
  assert.equal(h.rows.length,85);assert.equal(h.plans.has('kita'),false);
});
