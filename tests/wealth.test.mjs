import test from 'node:test';
import assert from 'node:assert/strict';
import {validState} from '../haushaltsdashboard/app/lib/storage.mjs';
import {forecast} from '../haushaltsdashboard/app/public/forecast.mjs';
import {emptyWealth,net,parseEuros,validateWealth,wealthReport} from '../haushaltsdashboard/app/public/wealth.mjs';

const today='2026-11-18';
const report={today,current:150.07,balance:{date:today}};
const position=(kind,valueCents,extra={})=>({id:kind,name:kind,kind,valueCents,date:today,...extra});
const point=(date,accountIncluded=true)=>({date,accountIncluded,assetsCents:10000,debtCents:2000});
const base={version:1,bookings:[],fixed:[]};

test('older dashboards, backups and empty states do not acquire a fictional balance',()=>{
  assert.equal(validState(base),true);
  assert.equal(validState({...base,wealth:emptyWealth()}),true);
  const none=wealthReport(emptyWealth(),{today,current:null,balance:null});
  assert.equal(none.hasValues,false);
  assert.equal(none.point.accountIncluded,false);
  assert.match(none.warnings.join(' '),/fehlt/);
  const zero=wealthReport(emptyWealth(),{...report,current:0});
  assert.equal(zero.hasValues,true);
  assert.equal(net(zero.point),0);
});

test('accepts German monetary input and decimal points without accepting signs or exponents',()=>{
  for(const [text,amount] of [[' 0 ',0],['1.234,56',123456],['100.00',10000],['0,01',1],['1.000.000',1e8],['1,2',120]])
    assert.equal(parseEuros(text),amount);
  for(const text of ['','-1','1e2','NaN','0,001','2.1,33','0x12','12 000'])assert.ok(Number.isNaN(parseEuros(text)));
});

test('all positive asset types and remaining debt are added only once, without the reference amounts',()=>{
  const data={...emptyWealth(),positions:[position('depot',10003,{basisCents:12000}),position('cash',3000),
    position('property',20000000),position('other',30000),position('loan',12345000,{basisCents:15000000})]};
  const copy=structuredClone(data);
  assert.equal(validateWealth(data),null);
  const result=wealthReport(data,report);
  assert.deepEqual(result.groups,{cash:18007,depot:10003,property:20000000,other:30000});
  assert.equal(result.point.debtCents,12345000);
  assert.equal(net(result.point),7713010);
  assert.deepEqual(data,copy);
});

test('overdraft is a debt and excluding the account removes the overdraft',()=>{
  const data={...emptyWealth(),positions:[position('cash',5000),position('loan',20000)]};
  const bank={...report,current:-110.05};
  const w=wealthReport(data,bank);
  assert.equal(w.point.assetsCents,5000);
  assert.equal(w.point.debtCents,31005);
  assert.equal(net(w.point),-26005);
  assert.equal(net(wealthReport({...data,includeAccount:false},bank).point),-15000);
});

test('reuses actual booked account movement without treating investment flows or future plans as assets',()=>{
  const wealth={...emptyWealth(),positions:[position('depot',55000)]};
  const state={...base,wealth,forecast:{automatic:false,protectedBalance:250},bookings:[
    {date:'17.11.2026',amount:-100,category:'ETF',flowType:'investment',payee:'Depot',purpose:'Kauf'},
    {date:'19.11.2026',amount:-100,category:'ETF',flowType:'investment',payee:'Depot',purpose:'Kauf'}
  ]};
  const bank={date:'2026-11-16',amount:1000};
  const f=forecast(state,bank,{today});
  assert.equal(f.current,900);
  assert.equal(net(wealthReport(wealth,f).point),145000);
  assert.deepEqual(forecast({...state,wealth:undefined},bank,{today}),f);
});

test('only consecutive comparable earlier dates contribute to change and graph',()=>{
  const history=[point('2026-11-17'),point('2026-11-14'),point(today),point('2026-11-16',false),point('2026-11-19')];
  const data={...emptyWealth(),history};
  const w=wealthReport(data,report);
  assert.equal(w.previous.date,'2026-11-17');
  assert.equal(w.difference,7007);
  assert.deepEqual(w.trend.map(p=>p.date),['2026-11-17',today]);
  assert.equal(w.trend.at(-1).assetsCents,15007);
  assert.equal(history[2].assetsCents,10000);
  const changed=wealthReport({...data,includeAccount:false,positions:[position('cash',10000)]},report);
  assert.equal(changed.difference,null);
  assert.equal(changed.trend.length,1);
});

test('old values are marked and future values are excluded',()=>{
  const data={...emptyWealth(),positions:[position('cash',15000,{date:'2026-10-18'}),position('loan',900,{date:'2026-11-19'})]};
  const w=wealthReport(data,{...report,balance:{date:'2026-11-14'}});
  assert.equal(net(w.point),30007);
  assert.equal(w.warnings.length,3);
});

test('server and import validation reject malformed balances, positions, dates and duplicates',()=>{
  const pos=position('loan',10000);
  const p=point(today);
  const invalid=[null,{},[],{...emptyWealth(),includeAccount:1},
    ...[null,{...pos,name:' '},{...pos,kind:'constructor'},{...pos,date:'2026-02-29'},
      {...pos,valueCents:-1},{...pos,valueCents:0.1},{...pos,valueCents:1e15},{...pos,basisCents:9000},
      {...pos,name:'Haushaltskonto'},position('other',5,{basisCents:10})].map(item=>({...emptyWealth(),positions:[item]})),
    {...emptyWealth(),positions:[pos,{...pos,id:'second',name:' LOAN '}]},
    {...emptyWealth(),positions:[pos,{...pos,name:'Another'}]},
    ...[[p,p],[{...p,date:'bad'}],[{...p,accountIncluded:null}],[{...p,debtCents:-1}],[{...p,assetsCents:'100'}]]
      .map(history=>({...emptyWealth(),history}))];
  for(const wealth of invalid){
    assert.ok(validateWealth(wealth));
    assert.equal(validState({...base,wealth}),false);
  }
});
