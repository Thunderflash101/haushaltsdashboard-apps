import test from 'node:test';
import assert from 'node:assert/strict';
import {reportMonths,monthlyReport,reportCSV} from '../haushaltsdashboard/app/public/report.mjs';
import {validateFinanceState} from '../haushaltsdashboard/app/public/finance.mjs';

const today='2026-03-19';
const booking=(date,amount,category='Einkauf',extra={})=>({
  date,amount,category,fixed:'Nein',payee:'Privater Name',purpose:'Privater Zweck',account:'Privates Konto',...extra
});
const run=(bookings,key='2026-03',rest={})=>monthlyReport({bookings,...rest},key,today);

test('month selection ignores future bookings, handles gaps, duplicates and empty data',()=>{
  const bookings=[booking('04.01.2026',-100),booking('01.04.2026',-100),booking('20.03.2026',-999),
    booking('04.01.2026',-100),booking('01.12.2025',10)];
  assert.deepEqual(reportMonths(bookings,today),['2026-01','2025-12']);
  assert.equal(run(bookings),null);
  assert.equal(run(bookings,'2026-04'),null);
  assert.equal(run([],'2026-02'),null);
  assert.equal(run([],'bad'),null);
});

test('cash reconciles to cents, independent of splits, transfers, refund attribution and savings',()=>{
  const part=(kind,category,amount,fixed='Nein')=>({kind,category,amount,fixed});
  const state={bookings:[
    booking('01.03.2026',2000,'Gehalt'),
    booking('02.03.2026',250,'Haushaltsgeld',{householdContribution:true}),
    booking('03.03.2026',-100.55,'Split',{financeId:'order',splits:[
      part('expense','Wohnen',40.55,'Ja'),part('expense','Einkauf',20),part('investment','ETFs',30),part('transfer','Haushaltsgeld',10)]}),
    booking('04.03.2026',15.12,'Erstattung',{flowType:'refund',financeId:'refund',refund:{targetId:'order',allocations:[
      part('expense','Wohnen',10.12,'Ja'),part('investment','ETFs',5)]}}),
    booking('05.03.2026',-50,'ETFs'),
    booking('06.03.2026',20,'ETFs'),
    booking('07.03.2026',30,'Haushaltsgeld'),
    booking('08.03.2026',-5.22,'Strom',{fixed:'Möglich',reviewReason:'Klären'}),
    booking('23.03.2026',-999,'Später')
  ],bankReview:[{booking:booking('15.03.2026',-150)}],fixed:[{name:'Plan',monthly:100}],wealth:{positions:[]}};
  assert.equal(validateFinanceState(state),null);
  const copy=structuredClone(state);
  const r=monthlyReport(state,'2026-03',today);
  assert.equal(r.incoming,231512);
  assert.equal(r.outgoing,15577);
  assert.equal(r.balance,215935);
  assert.equal(r.spending,5565);
  assert.equal(r.refunded,1012);
  assert.equal(r.fixed,3565);
  assert.equal(r.variable,2000);
  assert.equal(r.reviews,1);
  assert.equal(r.count,8);
  assert.deepEqual(r.flows.map(x=>[x.incoming,x.outgoing]),[[225000,6577],[1512,0],[2000,8000],[3000,1000]]);
  assert.equal(r.flows.reduce((n,x)=>n+x.incoming-x.outgoing,0),r.balance);
  assert.equal(r.categories.reduce((n,x)=>n+x.value,0),r.spending);
  assert.deepEqual(state,copy);
});

test('current month comparison stops at the last actual booking, even with a later scheduled entry',()=>{
  const r=run([booking('10.02.2026',-55),booking('18.02.2026',-45),booking('12.03.2026',-40),booking('21.03.2026',-75)]);
  assert.equal(r.partial,true);
  assert.equal(r.throughDay,12);
  assert.equal(r.last,'2026-03-12');
  assert.equal(r.spending,4000);
  assert.equal(r.delta,-1500);
  assert.equal(r.decrease.name,'Einkauf');
});

test('closed months compare full calendar months across year boundaries and include disappearing categories',()=>{
  const r=run([booking('31.12.2025',-300,'Wohnen'),booking('12.01.2026',-200,'Freizeit')],'2026-01');
  assert.equal(r.partial,false);
  assert.equal(r.throughDay,31);
  assert.equal(r.delta,-10000);
  assert.equal(r.increase.name,'Freizeit');
  assert.equal(r.decrease.name,'Wohnen');
  assert.deepEqual(r.categories.at(-1),{name:'Wohnen',value:0,delta:-30000});
});

test('no prior data inside the comparison period never implies zero cost',()=>{
  for(const rows of [[],[booking('20.02.2026',-90)]]){
    const r=run([...rows,booking('08.03.2026',-100)]);
    assert.equal(r.delta,null);
    assert.equal(r.categories[0].delta,null);
    assert.equal(r.increase,undefined);
    assert.equal(r.decrease,undefined);
  }
});

test('refunds stay in the month they arrive, including a negative category',()=>{
  const r=run([booking('02.02.2026',-50,'Einkauf',{financeId:'a'}),
    booking('03.03.2026',45,'Erstattung',{financeId:'b',flowType:'refund',
      refund:{targetId:'a',allocations:[{amount:45,category:'Einkauf',fixed:'Nein',kind:'expense'}]}})]);
  assert.equal(r.spending,-4500);
  assert.equal(r.balance,4500);
  assert.equal(r.categories[0].value,-4500);
  assert.equal(r.delta,-9500);
});

test('budget carry uses the recorded rates, no credit from missing months, overspend first',()=>{
  const r=run([booking('10.01.2026',-60),booking('12.03.2026',-90),booking('12.03.2026',-35,'Freizeit')],
    '2026-03',{budgets:{Einkauf:150,Freizeit:30},rollovers:{Einkauf:{'2026-01':100,'2026-03':150}}});
  assert.deepEqual(r.budgets,[{name:'Freizeit',limit:3000,carry:0,value:3500,remaining:-500},
    {name:'Einkauf',limit:19000,carry:4000,value:9000,remaining:10000}]);
});

test('CSV uses German decimals and protects text labels, without any individual transaction fields',()=>{
  const r=run([booking('05.03.2026',-0.01,' =SUM(A1;A3)'),booking('06.03.2026',-1,'Bücher; "Neu"'),
    booking('07.03.2026',-1,'\r\n@Bad')]);
  const csv=reportCSV(r);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('"\'=SUM(A1;A3)";0,01;'));
  assert.ok(csv.includes('"\'@Bad"'));
  assert.ok(csv.includes('"Bücher; ""Neu"""'));
  assert.ok(csv.includes(';-2,01\r\n'));
  assert.doesNotMatch(csv,/Privater Name|Privater Zweck|Privates Konto/);
  assert.doesNotMatch(JSON.stringify(r),/Privater Name|Privater Zweck|Privates Konto/);
});
