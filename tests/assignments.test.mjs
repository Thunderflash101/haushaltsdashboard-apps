import test from 'node:test';
import assert from 'node:assert/strict';
import {assignIncoming,destinations,recommend,linkPatch} from '../haushaltsdashboard/app/public/assignments.mjs';
import {contractHistories,validateContractLinks} from '../haushaltsdashboard/app/public/contracts.mjs';
import {forecast,monthlyBudget,defaults} from '../haushaltsdashboard/app/public/forecast.mjs';
import {reconcile} from '../haushaltsdashboard/app/lib/banking.mjs';
import {validState} from '../haushaltsdashboard/app/lib/storage.mjs';
import {bookingEdit} from '../haushaltsdashboard/app/public/booking-tools.mjs';

const payee='Gemeinde Beispiel',today='2026-11-18';
const debit=(extra={})=>({date:'10.11.2026',amount:-290,payee,purpose:'PK: 2',category:'Abgaben',fixed:'Ja',...extra});
const state=()=>({version:1,bookings:[],fixed:[{name:'Kindergarten',category:'Betreuung',monthly:290,rhythm:'monatlich',status:'Ja',dueDay:10,matchKeyword:payee}],
  contracts:[{id:'tax',name:'Grundsteuer',provider:payee,category:'Abgaben',amount:215,cycleMonths:3,dueDay:10,anchorMonth:2,
    matchKeyword:payee,status:'active',priceMode:'observed',noticeUnit:'months',renewalMonths:0}],
  forecast:defaults({balanceSource:'manual',manualBalance:{amount:1000,date:today},useBudgets:false})});

test('same recipient and wrong initial category: bank imports use the full quarterly amount and monthly plan',()=>{
  const s=state();
  const incoming=[debit({bankId:'a'}),debit({bankId:'b',date:'12.11.2026',amount:-215})];
  assert.equal(reconcile(s,incoming,'').added,2);
  assert.equal(s.bookings[0].fixedIndex,0);
  assert.equal(s.bookings[0].category,'Betreuung');
  assert.equal(s.bookings[1].contractId,'tax');
  assert.ok(validState(JSON.parse(JSON.stringify(s))));
  assert.equal(reconcile(s,incoming,'').duplicates,2);
  const events=forecast(s,null,{today}).events.filter(e=>e.month==='2026-11'&&e.type==='fixed');
  assert.equal(events.length,2);
  assert.ok(events.every(e=>e.status==='booked'));
  assert.equal(new Set(events.map(e=>e.booking.index)).size,2);
});
test('purpose takes precedence over old amounts, conflicting texts and off-cycle amounts require review',()=>{
  const s=state();
  const rows=[debit({purpose:'Kita-Beitrag',amount:-215}),debit({purpose:'Grundsteuer B',amount:-290}),
    debit({date:'10.10.2026',amount:-215}),debit({purpose:'Kindergarten und Grundsteuer'}),debit({amount:-360}),
    debit({amount:-303}),debit({purpose:'Essensgeld',amount:-290})];
  assignIncoming(s,rows);
  assert.equal(rows[0].fixedIndex,0);assert.equal(rows[1].contractId,'tax');
  for(const b of rows.slice(2,5)){
    assert.equal(b.reviewReason,'Zuordnung prüfen');
    assert.equal(b.contractId,undefined);assert.equal(b.fixedIndex,undefined);
  }
  assert.equal(rows[5].fixedIndex,0);assert.deepEqual(rows[6],debit({purpose:'Essensgeld'}));
  assert.equal(contractHistories(s.contracts,rows,today).get('tax').rows.length,1);
});
test('fixedIndex zero wins over same category, payee, amount and unlinked candidates in the forecast',()=>{
  const s=state();
  s.fixed[0].category='Abgaben';
  s.bookings=[debit({amount:-215,fixedIndex:0}),debit({amount:-290})];
  const result=forecast(s,null,{today});
  const events=result.events.filter(e=>e.month==='2026-11'&&e.type==='fixed');
  assert.equal(events.find(e=>e.name==='Kindergarten').booking.index,0);
  assert.equal(events.find(e=>e.name==='Grundsteuer').booking.index,1);
  assert.deepEqual(contractHistories(s.contracts,s.bookings,today).get('tax').rows.map(r=>r.index),[1]);
  assert.equal(monthlyBudget(s,{today,key:today.slice(0,7)}).rows.length,2);
});
test('manual links survive reimport and only teach matching accounts and recipients',()=>{
  const s=state();
  const original=debit({purpose:'MREF: Test-ABC',fixedIndex:0,account:'A',bankId:'source'});
  s.bookings=[original];
  const targets=destinations(s);
  const b=debit({amount:-380,account:'A',purpose:'MREF: Test-ABC'});
  assert.equal(recommend(b,targets,s.bookings).target.key,'fixed:0');
  assert.ok(!recommend({...b,account:'B'},targets,s.bookings)?.target);
  assert.ok(!recommend({...b,payee:'Anderer Empfänger'},targets,s.bookings)?.target);
  const before=structuredClone(s.bookings);
  assignIncoming(s,s.bookings);
  reconcile(s,[{...original,flowType:'transfer'}],'A');
  assert.deepEqual(s.bookings,before);
  const revert=bookingEdit(s.bookings,[{index:0,patch:linkPatch(targets[0])}]);
  assert.equal(s.bookings[0].contractId,'tax');assert.equal(s.bookings[0].fixedIndex,undefined);
  assert.equal(revert(s.bookings),true);assert.deepEqual(s.bookings,before);
});
test('no change for protected bookings or manual-only contracts, no double targets',()=>{
  const s=state();
  const protectedRows=[{fixedManual:true},{reviewed:true},{contractId:'tax'},{transferPeerId:'peer'},
    {purpose:'Kindergarten',flowType:'transfer'},{amount:100},{currency:'USD'},{forecastOneOff:true},
    {splits:[{},{}]},{payee:'PayPal'},{categoryManual:true},{refund:{}}].map(debit);
  const before=structuredClone(protectedRows);
  assignIncoming(s,protectedRows);assert.deepEqual(protectedRows,before);
  s.contracts[0].matchMode='manual';s.contracts[0].linkedFixedIndex=0;
  assert.equal(destinations(s).length,1);
  assert.equal(recommend(debit({purpose:'Grundsteuer'}),destinations(s)),null);
  for(const extra of [{fixedIndex:-1},{fixedIndex:'0'},{fixedIndex:1},{fixedIndex:0,amount:10},
    {fixedIndex:0,contractId:'tax'},{fixedIndex:0,assignmentPending:true},{fixedIndex:0,splits:[{},{}]}]){
    assert.ok(validateContractLinks({...s,bookings:[debit(extra)]}));
  }
});
