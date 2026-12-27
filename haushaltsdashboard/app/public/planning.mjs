import {analyzeMonth,cents,monthKey,shiftMonth} from './finance.mjs';

const month=s=>typeof s==='string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(s);
const amount=n=>Number.isFinite(n)&&n>=0&&n<1e12&&Math.abs(n*100-cents(n))<.001;
const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
export function validatePlanning(state){
  if(state.reserves!==undefined&&(!Array.isArray(state.reserves)||state.reserves.some(g=>
    !record(g)||typeof g.name!=='string'||!g.name.trim()||!amount(g.target)||!g.target||
    !amount(g.saved)||!month(g.due)||(g.rate!=null&&(!amount(g.rate)||!g.rate))||
    (g.included!==undefined&&typeof g.included!=='boolean')||
    (g.payment!==undefined&&(!record(g.payment)||!month(g.payment.month)||
      !amount(g.payment.total)||g.payment.total>g.saved||!amount(g.payment.booked)||g.payment.booked>g.payment.total))
  )))return 'Ungültiges Sparziel oder ungültige Einzahlung.';
  if(state.rollovers!==undefined&&(!record(state.rollovers)||Object.values(state.rollovers).some(limits=>
    !record(limits)||!Object.keys(limits).length||Object.entries(limits).some(([k,v])=>!month(k)||!amount(v)||!v)
  )))return 'Ungültiger Budgetübertrag.';
  return null;
}

// Keep the old base limit for closed months even after a later edit.
export function setBudget(state,category,limit,carry,key){
  const previous=state.budgets?.[category];
  state.budgets={...state.budgets,[category]:limit};
  state.rollovers={...state.rollovers};
  if(limit==null)delete state.budgets[category];
  if(!limit||!carry){delete state.rollovers[category];return;}
  const history=Object.hasOwn(state.rollovers,category)?state.rollovers[category]:
    {[shiftMonth(key,-1)]:previous>0?Number(previous):limit};
  state.rollovers={...state.rollovers,[category]:{...history,[key]:limit}};
}

export function budgetLimits(state,key,current){
  return budgetTimeline(state,[key],current).get(key);
}

// Evaluate the booked months once, even when comparing a full year of limits.
export function budgetTimeline(state,keys,current){
  const sorted=[...keys].sort();
  const result=new Map(sorted.map(key=>[key,new Map()]));
  const last=sorted.at(-1);
  if(!last||!Object.keys(state.rollovers||{}).length)return result;
  const months=new Map();
  for(const b of state.bookings||[]){
    const k=monthKey(b.date);
    if(!k||k>=last||k>=current)continue;
    if(!months.has(k))months.set(k,[]);
    months.get(k).push(b);
  }
  const history=[...months.keys()].sort().map(k=>[k,new Map(analyzeMonth(months.get(k),k,{spendingOnly:true}).categories)]);
  for(const [category,rates] of Object.entries(state.rollovers)){
    const dates=Object.keys(rates).sort();
    const base=k=>rates[dates.findLast(d=>d<=k)]??state.budgets[category];
    let carry=0,index=0;
    for(const key of sorted){
      // Missing months never earn carry. Future months do not project unused limits.
      while(key<=current&&index<history.length&&history[index][0]<key){
        const [k,expenses]=history[index++];
        if(k<dates[0])continue;
        carry=Math.max(0,carry+cents(base(k))-Math.max(0,cents(expenses.get(category)||0)));
      }
      result.get(key).set(category,{base:Number(base(key)),carry:key<=current?carry/100:0,since:dates[0]});
    }
  }
  return result;
}

export function goalPlan(goal,key){
  const {name,target,saved,due,included=true}=goal;
  const payment=goal.payment?.month===key?goal.payment:null;
  const paid=cents(payment?.total||0),booked=cents(payment?.booked||0);
  const remaining=Math.max(0,cents(target)-cents(saved));
  const index=m=>Number(m.slice(0,4))*12+Number(m.slice(5));
  const periods=Math.max(1,index(due)-index(key)+1);
  const required=Math.ceil((remaining+paid)/periods);
  const rate=goal.rate?cents(goal.rate):required;
  const open=Math.min(remaining,Math.max(0,rate-paid));
  const offset=remaining?Math.ceil((remaining-open)/rate):0;
  const expected=offset>index('9999-12')-index(key)?null:shiftMonth(key,offset);
  return {name,target,saved,due,included,required:required/100,rate:rate/100,open:open/100,
    reserved:included?(open+paid-booked)/100:0,paid:paid/100,remaining:remaining/100,
    progress:Math.min(100,100*saved/target),expected,late:remaining>0&&(!expected||expected>due)};
}

export function spendingPlan(report,reserves=[]){
  const {today,budget,available,freeUntil,events,points}=report,key=today.slice(0,7);
  const goals=reserves.map(g=>goalPlan(g,key));
  const reserved=goals.reduce((n,g)=>n+cents(g.reserved),0);
  const open=goals.reduce((n,g)=>n+(g.included?cents(g.open):0),0);
  const expenses=events.filter(e=>e.amount<0&&e.status==='planned');
  const once=expenses.filter(e=>e.type==='once'&&e.date.startsWith(key)).reduce((n,e)=>n-cents(e.amount),0);
  const monthly=budget.remaining===null?null:cents(budget.remaining)-reserved-once;
  // Both caps already cover scheduled bills. They constrain the same money.
  const cash=available===null?null:cents(available)-open;
  const free=monthly===null?null:Math.min(monthly,cash??Infinity);
  const last=new Date(Date.parse(shiftMonth(key,1)+'-01')-86400000).toISOString().slice(0,10);
  const until=freeUntil<last?freeUntil:last,days=1+(Date.parse(until)-Date.parse(today))/86400000;
  const perDay=free===null?null:Math.floor(Math.max(0,free)/days);
  const shortfall=points.find(p=>p.free<0);
  const large=expenses.filter(e=>Date.parse(e.date)-Date.parse(today)<30*86400000)
    .sort((a,b)=>a.amount-b.amount).slice(0,3);
  return {goals,reserved:reserved/100,open:open/100,once:once/100,until,days,large,shortfall,
    cash:cash===null?null:cash/100,monthly:monthly===null?null:monthly/100,free:free===null?null:free/100,
    daily:perDay===null?null:perDay/100,weekly:perDay===null?null:perDay*Math.min(7,days)/100};
}

export function simulatePurchase(report,price,date){
  if(!amount(price)||!price||!report.points.some(p=>p.date===date))return null;
  let low=Infinity,breach=null;
  const cost=cents(price);
  for(const p of report.points){
    if(p.date<date)continue;
    const balance=cents(p.balance)-cost;
    low=Math.min(low,balance);
    if(!breach&&balance<cents(report.protected))breach=p.date;
  }
  const plan=report.plan;
  const monthly=plan.monthly!==null&&date.startsWith(report.today.slice(0,7))?cents(plan.monthly)-cost:null;
  const cash=date<=report.freeUntil&&plan.cash!==null?cents(plan.cash)-cost:null;
  const rest=Math.min(monthly??Infinity,cash??Infinity);
  return {low:low/100,end:(cents(report.endBalance)-cost)/100,breach,rest:Number.isFinite(rest)?rest/100:null};
}
