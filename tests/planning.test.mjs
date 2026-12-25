import test from 'node:test';
import assert from 'node:assert/strict';
import {budgetLimits,goalPlan,setBudget,simulatePurchase} from '../haushaltsdashboard/app/public/planning.mjs';
import {forecast} from '../haushaltsdashboard/app/public/forecast.mjs';
import {collectNotices} from '../haushaltsdashboard/app/public/notices.mjs';
import {validState} from '../haushaltsdashboard/app/lib/storage.mjs';

const today='2026-11-18',key='2026-11';
const base=()=>({version:1,bookings:[],fixed:[],incomes:{[key]:{joern:1000}},budgets:{},
  forecast:{automatic:false,balanceSource:'manual',manualBalance:{amount:850,date:today},buffer:50}});
const goal={name:'Auto',target:1000,saved:700,due:'2027-01'};
const run=s=>forecast(s,null,{today});
const expense=(date,amount,extra={})=>({date,amount,category:'Markt',payee:'Test',purpose:'Einkauf',fixed:'Nein',...extra});
const once=(date,amount)=>({date,id:'once',name:'Kauf',amount,kind:'expense',matchKeyword:'Test'});
test('savings ceil to cents, include the target month, allow late goals and cap the last payment',()=>{
  assert.equal(goalPlan({...goal,saved:699.99},key).required,100.01);
  const p=goalPlan({...goal,rate:75},key);
  assert.equal(p.expected,'2027-02');assert.equal(p.late,true);
  assert.equal(goalPlan({...goal,due:'2026-10'},key).required,300);
  assert.equal(goalPlan({...goal,saved:999.95,rate:100},key).open,.05);
  assert.equal(goalPlan({...goal,saved:1100},key).progress,100);
  assert.equal(goalPlan({...goal,included:false},key).reserved,0);
});
test('partial savings and booked investments consume the monthly budget exactly once',()=>{
  const s=base();
  s.reserves=[{...goal,saved:740,payment:{month:key,total:40,booked:30}}];
  s.bookings=[expense('10.11.2026',-30,{category:'ETFs',flowType:'investment'})];
  const p=run(s).plan;
  assert.equal(p.open,60);assert.equal(p.reserved,70);assert.equal(p.monthly,900);assert.equal(p.cash,740);
  assert.equal(goalPlan(s.reserves[0],'2026-12').open,130);
});
test('budget carry includes split spending and refunds but never turns a deficit into debt',()=>{
  const s=base();
  s.bookings=[expense('01.10.2026',-90,{splits:[{amount:60,category:'Markt',kind:'expense',fixed:'Nein'},
    {amount:30,category:'ETFs',kind:'investment',fixed:'Nein'}]}),
    expense('02.10.2026',10,{flowType:'refund',refund:{allocations:[{amount:10,kind:'expense',category:'Markt',fixed:'Nein'}]}})];
  setBudget(s,'Markt',100,true,key);
  const r=run(s);
  assert.equal(r.flexibleMonths[0].rows[0].target,150);
  assert.equal(r.flexibleMonths[1].rows[0].target,100);
  assert.equal(r.plan.monthly,1000);
  s.bookings.push(expense('08.11.2026',-180));
  assert.equal(budgetLimits(s,'2026-12','2026-12').get('Markt').carry,0);
  setBudget(s,'Markt',100,false,key);
  assert.equal(run(s).flexibleMonths[0].rows[0].target,100);
});
test('missing months do not mint carry and new limits do not reprice old months',()=>{
  const s=base();
  s.bookings=[expense('12.10.2026',-70),expense('12.11.2026',-85)];
  setBudget(s,'Markt',100,true,key);
  setBudget(s,'Markt',200,true,'2026-12');
  assert.equal(budgetLimits(s,'2027-01','2027-01').get('Markt').carry,45);
  setBudget(s,'Markt',null,false);
  assert.deepEqual(s.rollovers,{});
});
test('yearly obligations, one-off debits, savings and protected money are separate constraints',()=>{
  const s=base();
  s.fixed=[{name:'Police',monthly:10,status:'Ja',rhythm:'jährlich',anchorMonth:11,dueDay:20,category:'Auto'}];
  s.reserves=[goal];s.forecast.oneOffs=[once('2026-11-22',-50)];
  let r=run(s);
  assert.equal(r.budget.rows[0].annual,120);assert.equal(r.budget.remaining,990);
  assert.equal(r.plan.monthly,840);assert.equal(r.plan.free,530);
  assert.equal(r.plan.days,13);assert.equal(r.plan.daily,40.76);assert.equal(r.plan.weekly,285.32);
  assert.deepEqual(r.plan.large.map(e=>e.amount),[-120,-50]);
  s.forecast.oneOffs=[once('2026-11-17',-50)];s.bookings=[expense('17.11.2026',-50)];
  r=run(s);assert.equal(r.plan.once,0);assert.equal(r.plan.monthly,840);
});
test('short month ends and missing income or balance are explicit',()=>{
  const s=base();
  s.forecast.manualBalance=null;
  assert.equal(run(s).plan.free,1000);assert.equal(run(s).plan.cash,null);
  assert.equal(simulatePurchase(run(s),100,today),null);
  const p=forecast(s,null,{today:'2026-11-30'}).plan;
  assert.equal(p.daily,p.weekly);assert.equal(p.days,1);
  s.incomes={};assert.equal(run(s).plan.free,null);assert.equal(run(s).plan.daily,null);
});
test('6 and 12 month horizons clamp to calendar dates even on leap day',()=>{
  const s=base();
  s.forecast.horizon=180;assert.equal(forecast(s,null,{today:'2027-08-31'}).end,'2028-02-29');
  s.forecast.horizon=365;assert.equal(forecast(s,null,{today:'2028-02-29'}).end,'2029-02-28');
});
test('simulation only affects days from the purchase and reports a later shortfall without mutating state',()=>{
  const s=base();
  s.forecast.oneOffs=[once('2026-11-26',-250)];
  const r=run(s),copy=structuredClone(r);
  const result=simulatePurchase(r,600,'2026-11-21');
  assert.deepEqual(result,{low:0,end:0,breach:'2026-11-26',rest:-50});
  assert.equal(simulatePurchase(r,600,'2026-11-28').breach,'2026-11-28');
  assert.equal(simulatePurchase(r,600,'2026-11-10'),null);
  assert.deepEqual(r,copy);
});
test('a later forecast deficit has a single notice even when it lasts several days',()=>{
  const s=base();
  s.forecast.horizon=365;s.forecast.oneOffs=[once('2027-04-04',-950)];
  const r=run(s);assert.equal(r.plan.shortfall.date,'2027-04-04');
  const gaps=collectNotices(r,s,[]).filter(n=>n.key==='forecast-low');
  assert.equal(gaps.length,1);assert.match(gaps[0].detail,/04.04.2027/);
});
test('legacy reserves are accepted, malformed goals, payments and carry rules fail validation',()=>{
  const s=base();s.reserves=[goal];assert.equal(validState(s),true);
  for(const g of [{rate:-1},{due:'2026-13'},{included:'yes'},{saved:-1},{payment:{month:key,total:20,booked:21}}]){
    assert.equal(validState({...s,reserves:[{...goal,...g}]}),false);
  }
  assert.equal(validState({...s,rollovers:{Markt:{[key]:-100}}}),false);
});
test('a yearly invoice with indivisible cents is funded exactly over twelve months',()=>{
  const s=base();
  s.fixed=[{name:'Police',monthly:100/12,status:'Ja',rhythm:'jährlich',anchorMonth:11,dueDay:20,category:'Auto'}];
  let total=0;
  for(let m=1;m<=12;m++){
    const r=forecast(s,null,{today:'2026-'+String(m).padStart(2,'0')+'-01'});
    total+=Math.round(r.budget.obligations*100);
  }
  assert.equal(total,10000);
});
