import {berlinToday,bookingParts,cents,flowKind,inflowKind,monthKey,shiftMonth} from './finance.mjs';
import {daysInMonth,isoDate} from './forecast.mjs';
import {budgetTimeline} from './planning.mjs';

export const types={expense:'Ausgaben',investment:'Geldanlagen',transfer:'Umbuchungen',income:'Einnahmen'};
const valid=key=>/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(key);
export function budgetMonths(bookings,today=berlinToday()){
  const current=today.slice(0,7);
  const keys=new Set(Array.from({length:12},(_,i)=>shiftMonth(current,-i)));
  for(const b of bookings){
    const key=monthKey(b.date);
    if(valid(key)&&isoDate(b)<=today)keys.add(key);
  }
  return [...keys].sort().reverse();
}

// The selected month never influences its own baseline. A missing statement
// is different from zero spending in a month with other transactions.
function comparison(cells,throughDay){
  const prior=cells.slice(1).filter(c=>c.spent!==null);
  const mean=field=>prior.length?Math.round(prior.reduce((sum,c)=>sum+c[field],0)/prior.length):null;
  const average=mean('spent');
  const sameDayAverage=throughDay?mean('toDate'):null;
  for(const c of cells)c.delta=c.spent===null||average===null?null:c.spent-average;
  return {average,sameDayAverage};
}

// All figures in cents. Keep income, investments and transfers separate from spending,
// even when a category name occurs on both sides of the account.
export function budgetBoard(state,end,length,today=berlinToday()){
  const current=today.slice(0,7);
  if(!valid(end)||end>current||![3,6,12].includes(length))throw Error('Ungültiger Budgetzeitraum.');
  const months=Array.from({length},(_,i)=>shiftMonth(end,-i));
  const present=new Set(),rows=new Map(),names=new Set();
  const id=(kind,name)=>JSON.stringify([kind,name]);
  function ensure(kind,name){
    const key=id(kind,name);
    if(!rows.has(key)){
      rows.set(key,{kind,name,entries:new Map(),values:new Map()});
      names.add(name);
    }
    return rows.get(key);
  }
  const inRange=new Set(months);
  let throughDay=0;
  for(const b of state.bookings){
    const key=monthKey(b.date);
    if(!valid(key)||isoDate(b)>today)continue;
    const include=inRange.has(key);
    if(include)present.add(key);
    if(key===current&&end===current)throughDay=Math.max(throughDay,Number(b.date.slice(0,2)));
    function add(kind,name,value){
      const row=ensure(kind,name||'Sonstiges');
      if(!include)return;
      if(!row.entries.has(key))row.entries.set(key,[]);
      row.entries.get(key).push({booking:b,value});
      row.values.set(key,(row.values.get(key)||0)+value);
    }
    if(b.amount<0){
      for(const p of bookingParts(b))add(p.kind,p.category,p.cents);
    }else if(b.refund&&b.flowType==='refund'){
      for(const p of b.refund.allocations)add(p.kind,p.category,-cents(p.amount));
    }else{
      const kind=inflowKind(b);
      add(kind,b.category,(kind==='income'?1:-1)*cents(b.amount));
    }
  }
  for(const name of Object.keys(state.budgets||{}))ensure('expense',name);
  for(const name of [...(state.categories||[]),...(state.fixed||[]).map(x=>x.category),
    ...(state.contracts||[]).map(x=>x.category),...(state.rules||[]).map(x=>x?.category),'Lebensmittel','Mobilität - Tanken','Sonstiges']){
    if(typeof name==='string'&&name.trim()&&!names.has(name))ensure(name==='Gehalt'?'income':flowKind(name),name);
  }
  if(throughDay===daysInMonth(end))throughDay=0;
  const consumption=months.map(key=>({key,spent:present.has(key)?0:null,toDate:0}));
  const plans=budgetTimeline(state,months,current);
  const totals={spent:0,limit:0,covered:0,over:0,planned:0};
  for(const row of rows.values()){
    const configured=row.kind==='expense'&&Object.hasOwn(state.budgets||{},row.name)?Number(state.budgets[row.name]):0;
    row.cells=months.map((key,i)=>{
      const plan=plans.get(key).get(row.name);
      const carry=cents(plan?.carry||0);
      const limit=configured>0?cents(plan?.base??configured)+carry:null;
      const spent=present.has(key)?row.values.get(key)||0:null;
      const toDate=throughDay?(row.entries.get(key)||[]).reduce((sum,{booking,value})=>
        Number(booking.date.slice(0,2))<=throughDay?sum+value:sum,0):0;
      if(row.kind==='expense'&&spent!==null){
        consumption[i].spent+=spent;
        consumption[i].toDate+=toDate;
      }
      return {key,spent,toDate,limit,carry,remaining:limit!==null&&spent!==null?limit-spent:null};
    });
    row.current=row.cells[0];
    Object.assign(row,comparison(row.cells,throughDay));
    const {spent,limit,remaining}=row.current;
    if(row.kind==='expense')totals.spent+=spent??0;
    if(limit!=null){
      totals.limit+=limit;
      totals.covered+=spent??0;
      totals.planned++;
      if(remaining<0)totals.over++;
    }
  }
  const sorted=[...rows.values()].sort((a,b)=>Number(b.current.limit!==null)-Number(a.current.limit!==null)||
    Number(b.current.remaining<0)-Number(a.current.remaining<0)||
    Number(b.entries.size>0)-Number(a.entries.size>0)||Math.abs(b.current.spent)-Math.abs(a.current.spent)||a.name.localeCompare(b.name,'de'));
  return {months,present,rows:sorted,totals,throughDay,priorCount:present.size-Number(present.has(end)),
    consumption:{cells:consumption,current:consumption[0],...comparison(consumption,throughDay)}};
}
