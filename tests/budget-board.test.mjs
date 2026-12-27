import test from 'node:test';
import assert from 'node:assert/strict';
import {budgetBoard,budgetMonths} from '../haushaltsdashboard/app/public/budget-board.mjs';
import {budgetLimits,budgetTimeline} from '../haushaltsdashboard/app/public/planning.mjs';
import {monthlyReport} from '../haushaltsdashboard/app/public/report.mjs';
const today='2026-12-19',key='2026-12';
const b=(date,amount,category,extra={})=>({date,amount,category,payee:'Test',purpose:'Test',fixed:'Nein',...extra});
const get=(model,name,kind='expense')=>model.rows.find(r=>r.name===name&&r.kind===kind);

test('all booked months are reachable regardless of the planning horizon, with calendar gaps inside a period',()=>{
  const bookings=[b('01.02.2021',-5,'Archiv'),b('01.12.2026',-12,'Kino'),b('22.12.2026',-77,'Kino'),b('15.01.2027',-40,'Kino')];
  const options=budgetMonths(bookings,today);
  assert.equal(options.length,13);
  assert.equal(options[0],key);
  assert.equal(options.at(-1),'2021-02');
  assert.equal(options.includes('2027-01'),false);
  for(const length of [3,6,12]){
    const view=budgetBoard({bookings},key,length,today);
    assert.equal(view.months.length,length);
    assert.equal(view.totals.spent,1200);
    assert.equal(get(view,'Archiv').current.spent,0);
    assert.equal(get(view,'Kino').cells[1].spent,null);
    assert.equal(get(view,'Kino').average,null);
    assert.equal(get(view,'Kino').current.delta,null);
  }
  assert.equal(get(budgetBoard({bookings},'2021-02',3,today),'Archiv').current.spent,500);
  assert.throws(()=>budgetBoard({bookings},'2027-01',6,today));
});

test('a category without activity is zero in a month with data, missing months are not counted in averages',()=>{
  const bookings=[b('05.10.2026',-15,'Freizeit'),b('08.12.2026',-28,'Kino')];
  const model=budgetBoard({bookings},key,3,today);
  const row=get(model,'Freizeit');
  assert.deepEqual(row.cells.map(c=>c.spent),[0,null,1500]);
  assert.equal(row.average,1500);
  assert.equal(row.current.delta,-1500);
  assert.equal(row.cells[1].delta,null);
  const empty=budgetBoard({bookings:[],budgets:{Auto:50}},key,3,today);
  assert.equal(get(empty,'Auto').average,null);
  assert.equal(get(empty,'Auto').current.remaining,null);
});

test('includes inactive, contractual, fixed, rule, custom and unbudgeted categories and always offers food and fuel',()=>{
  const state={bookings:[],fixed:[{category:'Grundsteuer'}],contracts:[{category:'Tarif'}],
    categories:['Eigen','Eigen'],rules:[{category:'Regel'}],budgets:{Kita:295}};
  const view=budgetBoard(state,key,3,today);
  for(const name of ['Kita','Grundsteuer','Tarif','Eigen','Regel','Lebensmittel','Mobilität - Tanken']){
    assert.equal(view.rows.filter(x=>x.name===name).length,1,name);
  }
  assert.equal(get(view,'Eigen').current.limit,null);
  assert.equal(get(view,'Kita').current.limit,29500);
});

test('actuals agree with monthly report, keep original booking references and never deduct planned debits twice',()=>{
  const parts=[{amount:50.25,category:'Markt',kind:'expense',fixed:'Nein'},
    {amount:30,category:'Strom',kind:'expense',fixed:'Ja'},
    {amount:25,category:'Fonds',kind:'investment',fixed:'Nein'}];
  const state={bookings:[
    b('05.12.2026',-105.25,'Gemischt',{splits:parts,financeId:'b'}),
    b('10.12.2026',7.05,'Retoure',{flowType:'refund',financeId:'r',refund:{targetId:'b',allocations:[{...parts[0],amount:7.05}]}}),
    b('11.12.2026',-90,'Miete',{fixed:'Ja'}),b('02.12.2026',3000,'Gehalt'),
    b('12.12.2026',-200,'Haushaltsgeld'),b('14.12.2026',55,'Haushaltsgeld'),
    b('15.12.2026',18,'Fonds',{flowType:'investment'}),b('21.12.2026',-2,'Markt')],
    budgets:{Markt:40,Strom:50},fixed:[{name:'Strom',monthly:30,category:'Strom'}]};
  const copy=structuredClone(state);
  const view=budgetBoard(state,key,3,today);
  const row=get(view,'Markt');
  assert.equal(row.current.spent,4320);
  assert.equal(row.current.remaining,-320);
  assert.equal(row.entries.get(key)[0].booking,state.bookings[0]);
  assert.equal(row.entries.get(key)[1].value,-705);
  assert.equal(get(view,'Strom').current.spent,3000);
  assert.equal(get(view,'Fonds','investment').current.spent,700);
  assert.equal(get(view,'Haushaltsgeld','transfer').current.spent,14500);
  assert.equal(get(view,'Gehalt','income').current.spent,300000);
  assert.deepEqual(view.totals,{spent:16320,limit:9000,covered:7320,planned:2,over:1});
  assert.equal(view.totals.spent,monthlyReport(state,key,today).spending);
  assert.deepEqual(state,copy);
});

test('rolling limits respect rate changes, overspend and missing months without projecting carry into future months',()=>{
  const state={budgets:{Markt:125},rollovers:{Markt:{'2026-08':100,'2026-11':125}},
    bookings:[b('01.08.2026',-50,'Markt'),b('04.10.2026',-90,'Markt'),b('01.11.2026',-200,'Markt'),b('05.12.2026',-25,'Markt')]};
  const keys=['2027-01',key,'2026-11','2026-10','2026-09','2026-08'];
  const timeline=budgetTimeline(state,keys,key);
  assert.deepEqual(keys.map(k=>timeline.get(k).get('Markt').carry),[0,0,60,50,50,0]);
  for(const k of keys)assert.deepEqual(timeline.get(k),budgetLimits(state,k,key));
  const row=get(budgetBoard(state,key,6,today),'Markt');
  assert.deepEqual(row.cells.slice(0,4).map(x=>x.limit),[12500,18500,15000,15000]);
  assert.equal(row.cells[1].remaining,-1500);
  assert.equal(row.cells[3].remaining,null);
});

test('refund surplus is shown as a negative expense, not revenue',()=>{
  const bookings=[b('05.11.2026',-20,'Kleidung',{financeId:'shirt'}),b('01.12.2026',20,'Gutschrift',
    {flowType:'refund',financeId:'return',refund:{targetId:'shirt',allocations:[{category:'Kleidung',kind:'expense',amount:20,fixed:'Nein'}]}})];
  const row=get(budgetBoard({bookings,budgets:{Kleidung:50}},key,3,today),'Kleidung');
  assert.equal(row.current.spent,-2000);
  assert.equal(row.current.remaining,7000);
  assert.equal(row.average,2000);
  assert.equal(row.current.delta,-4000);
});

test('monthly bars compare against the available prior months, excluding the selected month and future bookings',()=>{
  const bookings=[b('01.10.2026',-100,'Markt'),b('01.11.2026',-60,'Markt'),
    b('18.11.2026',-100,'Markt'),b('08.12.2026',-110,'Markt'),b('10.12.2026',-25,'Kino'),
    b('19.12.2026',-50,'ETFs',{flowType:'investment'}),b('25.12.2026',-20,'Kino')];
  const view=budgetBoard({bookings,budgets:{Markt:90}},key,3,today);
  const market=get(view,'Markt');
  assert.equal(view.priorCount,2);
  assert.equal(market.average,13000);
  assert.deepEqual(market.cells.map(c=>c.delta),[-2000,3000,-3000]);
  assert.equal(market.current.remaining,-2000); // over limit but below average
  assert.equal(view.consumption.average,13000);
  assert.equal(view.consumption.current.delta,500);
  assert.equal(view.consumption.current.spent,view.totals.spent);
  assert.equal(get(view,'Kino').average,0);
  assert.equal(get(view,'Kino').current.delta,2500);
  const past=budgetBoard({bookings},'2026-11',3,today);
  assert.equal(past.priorCount,1);
  assert.equal(past.consumption.average,10000);
  assert.equal(past.consumption.sameDayAverage,null);
  assert.equal(get(past,'Markt').cells[1].delta,0);
});

test('same-day comparison uses the latest actual booking day, with refunds and gaps across years',()=>{
  const bookings=[b('01.11.2025',-80,'Markt'),b('09.11.2025',-100,'Markt'),
    b('07.11.2025',10,'Retoure',{flowType:'refund',refund:{allocations:[{category:'Markt',kind:'expense',amount:10}]}}),
    b('03.01.2026',-80,'Markt'),b('08.01.2026',200,'Gehalt'),b('18.01.2026',-900,'Markt')];
  const view=budgetBoard({bookings},'2026-01',3,'2026-01-15');
  const row=get(view,'Markt');
  assert.equal(view.throughDay,8);
  assert.equal(row.average,17000);
  assert.equal(row.sameDayAverage,7000);
  assert.equal(view.consumption.sameDayAverage,7000);
  assert.equal(view.consumption.current.spent,8000);
  assert.equal(row.current.delta,-9000);
  const missing=budgetBoard({bookings},'2026-02',3,'2026-02-15');
  assert.equal(missing.consumption.current.delta,null);
  assert.equal(missing.consumption.sameDayAverage,null);
});
