import {linked,fitsPlan,excludesPlan} from './assignments.mjs';
import {cents,flowKind,shiftMonth} from './finance.mjs';
import {contractTerm,matchesContractBooking} from './contracts.mjs';
import {accountBookings,addDays,isoDate} from './forecast.mjs';
import {isProcessor} from './booking-icons.mjs';

export const rhythms={1:'monatlich',2:'zweimonatlich',3:'vierteljährlich',6:'halbjährlich',12:'jährlich'};
const norm=s=>String(s??'').normalize('NFC').toLocaleLowerCase('de').trim().replace(/\s+/g,' ');
const month=iso=>Number(iso.slice(0,4))*12+Number(iso.slice(5,7));
const byDate=(a,b)=>a.iso.localeCompare(b.iso);
const planCycle=f=>Number(Object.keys(rhythms).find(k=>rhythms[k]===f.rhythm));
const recurring=/telefon|internet|abo\b|abos\b|streaming|versicherung|rundfunk|strom|gas\b|mobilfunk|mitgliedsbeitrag/i;

function groupsFor(state,bookings,today){
  const contracts=state.contracts||[],groups=new Map();
  const active=new Set(contracts.filter(c=>c.status==='active'&&!contractTerm(c,today).ended));
  const replaced=new Set(contracts.map(c=>c.linkedFixedIndex));
  const plans=(state.fixed||[]).map((f,index)=>({...f,index})).filter(f=>!replaced.has(f.index));
  const refunded=new Set(bookings.map(b=>b.refund?.targetId).filter(Boolean));
  for(const b of bookings){
    const iso=isoDate(b);
    if(b.assignmentPending||!iso||!(b.amount<0)||b.currency&&b.currency!=='EUR'||b.splits?.length||b.forecastOneOff||
      b.transferPeerId||b.refund||refunded.has(b.financeId)||flowKind(b.category,b.flowType)!=='expense')continue;
    const payee=norm(b.payee),category=norm(b.category);
    const candidates=contracts.filter(c=>matchesContractBooking(c,b,b.category)&&(!c.startDate||iso>=c.startDate)&&
      (!c.endDate||iso<=c.endDate||c.status==='active'&&c.renewalMonths>0));
    if(candidates.length>1||b.contractId&&!candidates.length)continue;
    const contract=candidates[0];
    let key,name,cycle,planned,plan;
    if(contract){
      if(!active.has(contract))continue;
      key=['contract',contract.id];name=contract.name;cycle=contract.cycleMonths;planned=cents(contract.amount);
    }else{
      if(!linked(b)&&(!payee||isProcessor(b)||b.fixedManual&&b.fixed==='Nein'))continue;
      const text=norm(b.payee+' '+b.purpose);
      const possible=plans.filter(f=>linked(b)?f.index===b.fixedIndex:!excludesPlan(b,f)&&norm(f.category)===category&&
        (norm(f.matchKeyword)?text.includes(norm(f.matchKeyword)):norm(f.name)===payee));
      if(possible.length>1)continue;
      plan=possible[0];
      if(plan){
        if(plan.status==='Nein'||plan.untilDate&&plan.untilDate<today||plan.startDate&&plan.startDate>iso)continue;
        cycle=planCycle(plan);
        if(cycle)planned=cents(plan.monthly*cycle);
      }
      const mandate=norm(b.purpose).match(/\bmref:\s*(\S+)/)?.[1]||'';
      key=['debit',payee,category,plan?.index,mandate];name=plan?.name||b.payee;
    }
    const identity=JSON.stringify([norm(b.account),...key]);
    if(!groups.has(identity))groups.set(identity,{name,category:b.category,contract,plan,planned,cycle,rows:[]});
    groups.get(identity).rows.push({b,iso,amount:cents(-b.amount)});
  }
  return groups.values();
}

// Only compare adjacent, regular payments. A gap or a second charge in the
// same month breaks the sequence, even if the amounts happen to agree.
function inspect(group,today){
  const rows=group.rows.sort(byDate),last=rows.at(-1),prev=rows.at(-2);
  const cycle=group.cycle||(prev&&month(last.iso)-month(prev.iso));
  if(!Object.hasOwn(rhythms,cycle)||month(today)-month(last.iso)>cycle+1)return null;
  const history=[];
  for(let i=rows.length-1;i>=0;i--){
    const r=rows[i];
    if(i>0&&month(r.iso)===month(rows[i-1].iso))break;
    if(month(last.iso)-month(r.iso)!==history.length*cycle||
      Math.abs(Number(last.iso.slice(8))-Number(r.iso.slice(8)))>8)break;
    history.push(r);
  }
  if(!history.length||!group.planned&&history.length<(cycle>=6?2:3))return null;
  if(!group.contract&&!group.plan&&!recurring.test(group.category)&&!history.some(r=>r.b.fixed==='Ja'))return null;
  const current=last.amount;
  const cut=history.findIndex(r=>r.amount!==current);
  const runs=cut<0?history.length:cut;
  const old=history[runs]?.amount;
  const stable=old!==undefined&&history[runs+1]?.amount===old;
  const recent=month(today)-month(history[runs-1].iso)<=Math.max(5,cycle+1);
  // A single anomaly between two stretches of the original price is not a reduction.
  const rebound=history[runs+1]?.amount===current;
  let previous=null,source=null;
  if(stable&&recent){previous=old;source='history';}
  else if(group.planned&&group.planned!==current){previous=group.planned;source='plan';}
  else if(!rebound&&recent&&old!==undefined&&cycle>=6){previous=old;source='single';}
  if(!previous&&runs<2&&!group.planned)return null;
  const delta=previous?current-previous:0;
  const repeated=source==='history'&&runs>=2;
  const kind=!delta?'steady':!repeated?'review':delta>0?'up':'down';
  return {...group,cycle,current,previous,delta,runs,kind,source,history,
    annual:repeated?delta*(12/cycle):0,changed:history[runs-1].iso};
}

function missingBills(report,bookings,bankFailed){
  if(bankFailed)return [];
  const {today}=report;
  const latest=bookings.reduce((d,b)=>isoDate(b)>d?isoDate(b):d,'');
  const result=[];
  for(const e of report.events||[]){
    if(e.type!=='fixed'||e.kind!=='expense'||e.status!=='planned'||e.estimated||!e.originalDate||e.amount>=0)continue;
    const after=addDays(e.originalDate,3);
    if(after>today||latest<after)continue;
    const key=e.originalDate.slice(0,7);
    // A changed amount can fail the forecast match. Do not claim it is missing.
    if(bookings.some(b=>b.amount<0&&isoDate(b).startsWith(key)&&
      (linked(b)?fitsPlan(b,e):!excludesPlan(b,e)&&b.category===e.category&&
      (!e.hint||norm(b.payee+' '+b.purpose).includes(norm(e.hint))))))continue;
    result.push(e);
  }
  return result;
}

export function priceWatch(state,report,account='',bankFailed=false){
  const bookings=accountBookings(state,account,report.today);
  const items=[];
  for(const group of groupsFor(state,bookings,report.today)){
    const row=inspect(group,report.today);
    if(row)items.push(row);
  }
  const rank={up:0,review:1,down:2,steady:3};
  items.sort((a,b)=>rank[a.kind]-rank[b.kind]||Math.abs(b.annual)-Math.abs(a.annual)||b.current-a.current);
  const annual=items.reduce((sum,r)=>sum+Math.max(0,r.annual),0);
  const reduced=items.reduce((sum,r)=>sum+Math.max(0,-r.annual),0);
  const missing=missingBills(report,bookings,bankFailed);
  return {items,annual,reduced,missing,changes:items.filter(i=>i.kind!=='steady')};
}

// A comparison is deliberately transient and cannot modify contracts or budgets.
export function compareOffer(current,cycle,target,fee=0){
  if(!Object.hasOwn(rhythms,cycle)||![current,target,fee].every(n=>Number.isSafeInteger(n)&&n>=0&&n<1e12))return null;
  const annual=(current-target)*(12/cycle);
  return {annual,first:annual-fee,monthly:Math.round(annual/12)};
}

// Compare flexible spending only with complete preceding months. Never
// extrapolate a month-to-date difference over a year.
export function spendingSignals(report){
  const current=report.today.slice(0,7);
  const rows=report.flexibleMonths?.find(m=>m.key===current)?.rows||[];
  const result=[];
  for(const row of rows){
    if(row.source!=='average'||row.category==='Sonstiges')continue;
    const amounts=[1,2,3].map(offset=>row.history.find(h=>h.month===shiftMonth(current,-offset))?.spent);
    if(amounts.some(n=>!(n>0)))continue;
    const baseline=amounts.map(cents).sort((a,b)=>a-b)[1],spent=cents(row.spent);
    if(spent-baseline>=Math.max(1000,Math.ceil(baseline*.2)))result.push({category:row.category,spent,baseline,extra:spent-baseline});
  }
  return result.sort((a,b)=>b.extra-a.extra);
}
