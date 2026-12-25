import test from 'node:test';
import assert from 'node:assert/strict';
import {priceWatch,compareOffer,spendingSignals} from '../haushaltsdashboard/app/public/prices.mjs';
import {collectNotices} from '../haushaltsdashboard/app/public/notices.mjs';
import {forecast} from '../haushaltsdashboard/app/public/forecast.mjs';
const today='2026-11-18';
const recurring=(values,extra={},cycle=1)=>values.map((amount,i)=>{
  const d=new Date(Date.UTC(2026,10-(values.length-1-i)*cycle,5));
  return {date:d.toISOString().slice(0,10).split('-').reverse().join('.'),payee:'Testanbieter',purpose:'Beitrag',amount:-amount,category:'Mobilfunk',fixed:'Ja',...extra};
});
const run=(bookings,state={},account='')=>priceWatch({bookings,...state},{today,events:[]},account);
const contract={id:'a',status:'active',category:'Mobilfunk',provider:'Testanbieter',matchKeyword:'Testanbieter',cycleMonths:1,amount:20,name:'Tarif',priceMode:'observed'};
test('only two successive new debits after two equal old ones generate savings',()=>{
 const single=run(recurring([20,20,25]));
 assert.equal(single.changes[0].kind,'review');assert.equal(single.annual,0);
 const increased=run(recurring([20,20,25,25]).reverse());
 assert.equal(increased.annual,6000);assert.equal(increased.changes[0].kind,'up');
 assert.equal(increased.changes[0].changed,'2026-10-05');
 const decrease=run(recurring([25,25,20,20]));
 assert.equal(decrease.reduced,6000);assert.equal(decrease.annual,0);
 assert.equal(decrease.changes[0].kind,'down');
});
test('outliers, reversals, steady charges, fluctuating sums and stale increases are not savings',()=>{
 for(const prices of [[20,20,50,20],[20,20,40,20,20],[20,20,20],[20,22,24,24],[20,20,25,25,25,25,25,25,25]]){
  assert.equal(run(recurring(prices)).annual,0);
 }
});
test('quarterly, biannual and yearly changes annualize in cents, not per month',()=>{
 for(const cycle of [2,3,6,12]){
  const result=run(recurring([10,10,12.01,12.01],{},cycle));
  assert.equal(result.annual,201*12/cycle);
 }
 assert.equal(run(recurring([40,60],{},12)).items[0].kind,'review');
});
test('parallel bills at one payee with distinct mandates or categories do not get mixed',()=>{
 const a=recurring([10,10,12,12],{purpose:'MREF: alpha'});
 const b=recurring([15,15,19,19],{purpose:'MREF: beta'});
 const c=recurring([25,25,26,26],{category:'Zubehör'});
 assert.equal(run([...a,...b,...c]).annual,8400);
 assert.equal(run([...a,...a]).items.length,0);
});
test('gaps, future dates, additional accounts and irregular payment days do not confirm a rise',()=>{
 const rows=recurring([10,10,12,12]);
 for(const extra of [{date:'20.11.2026'},{date:'05.12.2026'},{account:'other'},{date:'05.10.2026'}]){
  assert.equal(run([...rows.slice(0,3),{...rows[3],...extra}],{},'main').annual,0);
 }
 assert.equal(run([rows[0],...rows.slice(2)]).annual,0);
});
test('ignores incoming payments, investments, split bills, transfers, one-off debits, reversed amounts and processors',()=>{
 for(const extra of [{amount:50},{flowType:'investment'},{transferPeerId:'test'},{splits:[{},{}]},{payee:'PayPal'},{forecastOneOff:true},{fixedManual:true,fixed:'Nein'},{category:'Einkauf',fixed:'Nein'}]){
  assert.equal(run(recurring([20,20,40,40],extra)).items.length,0);
 }
 const rows=recurring([10,10,12,12]);rows.at(-1).financeId='ref';
 assert.equal(run([...rows,{...rows.at(-1),amount:12,refund:{targetId:'ref'}}]).annual,0);
});
test('contract plan variance remains provisional, while real history is counted only once',()=>{
 const contracts=[contract],fixed=[{name:'Tarif',matchKeyword:'Testanbieter',category:'Mobilfunk',monthly:20,rhythm:'monatlich',status:'Ja'}];
 const variance=run(recurring([25]),{contracts,fixed});
 assert.equal(variance.items[0].source,'plan');assert.equal(variance.annual,0);
 const rows=recurring([20,20,25,25]);
 const result=run(rows,{contracts,fixed});
 assert.equal(result.annual,6000);assert.equal(result.items.length,1);
 assert.equal(run(rows,{contracts:[contract,{...contract,id:'b'}]}).items.length,0);
 assert.equal(run(rows,{contracts:[{...contract,status:'ended'}]}).items.length,0);
 assert.equal(run(rows,{contracts:[{...contract,status:'cancelled',endDate:'2027-01-10'}]}).items.length,0);
});
test('fixed plans use the actual billing interval',()=>{
 const fixed=[{name:'Testanbieter',category:'Mobilfunk',monthly:10,status:'Ja',rhythm:'vierteljährlich'}];
 const r=run(recurring([34]),{fixed});
 assert.equal(r.items[0].previous,3000);assert.equal(r.items[0].delta,400);
});
test('a late charge needs a three-day grace period and data coverage, no possible matches or failed bank sync',()=>{
 const fixed=[{name:'Testanbieter',category:'Mobilfunk',monthly:20,status:'Ja',rhythm:'monatlich',dueDay:10,matchKeyword:'Testanbieter'}];
 const state={fixed,bookings:recurring([20],{payee:'Markt',category:'Lebensmittel',fixed:'Nein',date:'14.11.2026'})};
 const report=forecast(state,null,{today});
 assert.equal(priceWatch(state,report).missing.length,1);
 assert.equal(priceWatch(state,report,'',true).missing.length,0);
 assert.equal(priceWatch({...state,bookings:[]},report).missing.length,0);
 assert.equal(priceWatch(state,{...report,today:'2026-11-12'}).missing.length,0);
 assert.equal(priceWatch({...state,bookings:[...state.bookings,...recurring([50])]},report).missing.length,0);
});
test('offer calculator includes switching fees only in the first year and allows a cancellation scenario',()=>{
 assert.deepEqual(compareOffer(3000,3,2500,3000),{annual:2000,first:-1000,monthly:167});
 assert.deepEqual(compareOffer(3000,1,0),{annual:36000,first:36000,monthly:3000});
 for(const args of [[1,0,1],[1,1,-1],[1,1,1,-1],[1,1,NaN],[1,12,1.9]])assert.equal(compareOffer(...args),null);
});
test('unusual flexible spending uses median and both thresholds, not a projection',()=>{
 const row={category:'Freizeit',source:'average',spent:120,history:[{month:'2026-10',spent:100},{month:'2026-09',spent:900},{month:'2026-08',spent:95}]};
 const signals=r=>spendingSignals({today,flexibleMonths:[{key:'2026-11',rows:[r]}]});
 assert.equal(signals(row)[0].extra,2000);
 assert.equal(signals({...row,spent:119.99}).length,0);
 assert.equal(signals({...row,source:'budget'}).length,0);
 assert.equal(signals({...row,history:row.history.slice(1)}).length,0);
});
test('price notices are grouped separately from deadlines and link to the right filter',()=>{
 const state={bookings:recurring([20,20,25,25])};
 const prices={...run(state.bookings),signals:[]};
 const report={today,available:50,budget:{remaining:20,incomeKnown:true},balance:{date:today}};
 const n=collectNotices(report,state,[],{},Date.now(),prices);
 assert.deepEqual(n.map(i=>[i.target,i.key]),[['prices','up']]);
 assert.match(n[0].value,/60,00/);
});

test('separate plan keywords distinguish two products billed by the same company without mandates',()=>{
 const fixed=['Alpha','Beta'].map(name=>({name,matchKeyword:name,category:'Mobilfunk',monthly:10,status:'Ja',rhythm:'monatlich'}));
 const bookings=[...recurring([10,10,12,12],{purpose:'Tarif Alpha'}),...recurring([10,10,11,11],{purpose:'Tarif Beta'})];
 const result=run(bookings,{fixed});
 assert.equal(result.annual,3600);assert.equal(result.items.length,2);
});
