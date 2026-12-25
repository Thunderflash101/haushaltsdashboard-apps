import test from 'node:test';
import assert from 'node:assert/strict';
import {forecast} from '../haushaltsdashboard/app/public/forecast.mjs';
import {calendarEntries,calendarData,monthPayments,monthOffset,cashBreakdown} from '../haushaltsdashboard/app/public/payments.mjs';

const today='2026-11-18';
const fixed=(name,monthly,dueDay,extra={})=>({name,monthly,dueDay,category:name,status:'Ja',matchKeyword:name,rhythm:'monatlich',...extra});
const booking=(date,amount,extra={})=>({date,amount,category:'Strom',payee:'Strom',purpose:'Abschlag',fixed:'Ja',...extra});
const state=()=>({version:1,bookings:[],fixed:[],incomes:{'2026-11':{joern:3100}},reserves:[],
  forecast:{horizon:30,automatic:false,balanceSource:'manual',manualBalance:{amount:1860,date:today},buffer:200,protectedBalance:150}});
const calendar=s=>calendarData(s,forecast(s,null,{today}),'',null);
const payments=(s,month='2026-11',filter='all')=>monthPayments(calendar(s).entries,month,filter);

test('Monday-first weeks, leap day and dates clamped to the last day of the month',()=>{
  assert.equal(monthOffset('2026-11'),6);
  assert.equal(monthOffset('2027-02'),0);
  assert.equal(monthPayments([],'2028-02').days.length,29);
  const s=state();s.fixed=[fixed('Strom',90,31)];
  assert.equal(payments(s,'2027-02').days[27][0].amount,-90);
});
test('calendar extends the view to twelve months without changing saved settings or the main report',()=>{
  const s=state();s.fixed=[
    fixed('Quartal',25,20,{rhythm:'vierteljährlich',anchorMonth:2}),
    fixed('Jahr',10,3,{rhythm:'jährlich',anchorMonth:7})];
  const before=structuredClone(s),report=forecast(s,null,{today});
  const data=calendarData(s,report,'',null);
  assert.equal(data.last,'2027-10');
  assert.equal(report.end,'2026-12-18');
  assert.deepEqual(s,before);
  assert.equal(payments(s,'2027-02').open,75);
  assert.equal(payments(s,'2027-03').open,0);
  assert.equal(payments(s,'2027-07').open,120);
});
test('real bank dates replace due dates, and the calendar uses the same account and index as forecasting',()=>{
  const s=state();s.fixed=[fixed('Strom',80,3)];
  s.bookings=[booking('03.11.2026',-80,{account:'B'}),booking('04.11.2026',-81,{account:'A'}),booking('02.10.2026',-79,{account:'A'})];
  const report=forecast(s,null,{today,account:'A'}),data=calendarData(s,report,'A',null);
  assert.equal(data.first,'2026-10');
  const m=monthPayments(data.entries,'2026-11');
  assert.equal(m.days[2].length,0);
  assert.equal(m.days[3][0].extra,1);
  assert.equal(m.days[3][0].booking,s.bookings[1]);
  assert.deepEqual([m.paid,m.open,m.issues],[81,0,1]);
  assert.equal(monthPayments(data.entries,'2026-10').open,0);
});
test('shared split payment is counted once even when two plans match it',()=>{
  const s=state();s.fixed=[fixed('Strom',80,3),fixed('Gas',20,3)];
  s.bookings=[booking('04.11.2026',-100,{payee:'Strom Gas',splits:[
    {category:'Strom',amount:80,kind:'expense',fixed:'Ja'},{category:'Gas',amount:20,kind:'expense',fixed:'Ja'}]})];
  const m=payments(s);
  assert.equal(m.days[3].length,1);assert.equal(m.days[3][0].plans.length,2);
  assert.deepEqual([m.paid,m.open],[100,0]);
});
test('overdue dates are retained, excluded plans omitted, and late income never funds the available balance',()=>{
  const s=state();s.fixed=[fixed('Strom',80,3),fixed('Gas',20,25)];
  s.forecast.excluded=['fixed-1-2026-11'];
  s.forecast.incomePlans=[{id:'job',name:'Lohn',source:'fixed',amount:3000,day:15,startMonth:'2026-11',matchKeyword:'Gehalt'}];
  const m=payments(s);
  assert.equal(m.days[2][0].overdue,true);assert.equal(m.days[17].length,0);
  assert.equal(m.days[14][0].status,'issue');
  assert.deepEqual([m.issues,m.open,m.income],[2,80,0]);
  const report=forecast(s,null,{today});
  assert.equal(report.freeUntil,'2026-12-14');
  assert.equal(report.plan.cash,1350); // Both November and December electricity bills fall before the next salary.
});
test('large price changes are flagged for review without silently matching a bill',()=>{
  const s=state();s.fixed=[fixed('Strom',80,18)];s.bookings=[booking('17.11.2026',-118)];
  const m=payments(s);
  assert.equal(m.days[16][0].possibleAmount,-80);
  assert.equal(m.days[17][0].possibleDate,'2026-11-17');
  assert.deepEqual([m.paid,m.open],[118,80]);
  s.bookings.push(booking('18.11.2026',-111));
  assert.equal(payments(s).days[16][0].possibleAmount,undefined);
});
test('fixed and outstanding filters do not invent entries, and booked income does not count as a debit',()=>{
  const rows=calendarEntries([booking('01.11.2026',-40),booking('02.11.2026',-10,{fixed:'Nein'}),booking('03.11.2026',100)],[
    {date:'2026-11-20',amount:1000,status:'planned',type:'income',name:'Gehalt'},
    {date:'2026-11-21',amount:-65,status:'planned',type:'once',name:'Reifen'},
    {date:'2026-11-22',amount:250,status:'estimate-excluded',type:'income',name:'Bonus'}
  ],today);
  assert.equal(monthPayments(rows,'2026-11','fixed').paid,40);
  const pending=monthPayments(rows,'2026-11','pending');
  assert.deepEqual([pending.paid,pending.income,pending.open],[0,1000,65]);
  assert.equal(monthPayments(rows,'2026-11').paid,50);
});
test('account explanation precisely reconstructs the cash limit and counts already booked bills only once',()=>{
  const s=state();s.fixed=[fixed('Strom',80,3),fixed('Telefon',50,20)];
  s.bookings=[booking('04.11.2026',-80)];
  s.reserves=[{name:'Reise',target:1200,saved:0,due:'2027-10',rate:100}];
  s.forecast.oneOffs=[
    {id:'in',name:'Bonus',date:'2026-11-21',amount:20,kind:'income',matchKeyword:''},
    {id:'out',name:'Reifen',date:'2026-11-22',amount:-50,kind:'expense',matchKeyword:''},
    {id:'late',name:'Rest',date:'2026-11-25',amount:100,kind:'income',matchKeyword:''}];
  const report=forecast(s,null,{today});
  const x=cashBreakdown(report);
  assert.deepEqual(x,{through:'2026-11-22',fixed:50,other:50,credits:20});
  assert.equal(report.plan.cash,report.current+x.credits-x.fixed-x.other-report.protected-report.plan.open);
  assert.equal(report.plan.free,1330);
});
test('a negative cash limit yields no daily spend, and missing balance keeps the calendar usable',()=>{
  const s=state();s.fixed=[fixed('Strom',1600,20)];
  const report=forecast(s,null,{today});
  assert.equal(report.plan.free,-90);
  assert.equal(report.plan.daily,0);assert.equal(report.plan.weekly,0);
  s.forecast.manualBalance=null;
  assert.equal(cashBreakdown(forecast(s,null,{today})),null);
  assert.equal(payments(s).open,1600);
});
