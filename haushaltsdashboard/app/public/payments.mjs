import {cents,shiftMonth,bookingParts} from './finance.mjs';
import {accountBookings,daysInMonth,forecast,isoDate} from './forecast.mjs';

export const dayKey=(month,day)=>month+'-'+String(day).padStart(2,'0');
export const monthOffset=month=>(new Date(month+'-01T12:00Z').getUTCDay()+6)%7;
export const calendarLast=today=>shiftMonth(today.slice(0,7),11);
const priority={issue:0,open:1,income:2,paid:3};

// A matched plan annotates the real bank transaction. Even if several parts
// cover different plans, the account movement appears only once on its bank date.
export function calendarEntries(bookings,events,today){
  const matches=new Map(),entries=[];
  for(const e of events){
    if(e.status==='booked'&&e.booking){
      const index=e.booking.index;
      if(!matches.has(index))matches.set(index,[]);
      matches.get(index).push(e);
      continue;
    }
    if(!['planned','overdue-income'].includes(e.status))continue;
    const date=e.originalDate||e.date;
    const status=date<today?'issue':e.amount>0?'income':'open';
    entries.push({name:e.name,date,amount:e.amount,category:e.category,status,estimated:e.estimated,
      fixed:e.type==='fixed',payee:e.hint||e.name,overdue:date<today,planned:true});
  }
  bookings.forEach((b,index)=>{
    const date=isoDate(b);
    if(!date||date>today||!b.amount)return;
    const plans=matches.get(index)||[];
    const extra=plans.reduce((n,e)=>n+(e.amount<0?Math.max(0,cents(e.amount)-cents(e.booking.amount)):0),0);
    const fixed=plans.some(e=>e.type==='fixed')||b.amount<0&&(!!b.contractId||b.fixedIndex!==undefined||bookingParts(b).some(p=>p.fixed!=='Nein'));
    entries.push({name:b.payee||b.purpose||'Buchung',date,amount:b.amount,category:b.splits?.length?'Aufgeteilt':b.category,
      status:extra?'issue':'paid',fixed,extra:extra/100,plans,booking:b,planned:false});
  });
  flagPossibleIncreases(entries,today);
  return entries.sort((a,b)=>a.date.localeCompare(b.date)||priority[a.status]-priority[b.status]||a.amount-b.amount);
}

// A large increase can exceed the matching tolerance. Flag only unique
// candidates, without silently settling an obligation in the forecast.
function flagPossibleIncreases(entries,today){
  const debits=entries.filter(r=>r.booking&&r.amount<0&&!r.plans.length&&!r.booking.splits?.length&&
    !r.booking.forecastOneOff&&!r.booking.transferPeerId&&!r.booking.contractId&&r.booking.fixedIndex===undefined&&r.date.slice(0,7)===today.slice(0,7));
  const candidates=new Map();
  for(const plan of entries){
    if(!plan.planned||!plan.fixed||plan.date.slice(0,7)!==today.slice(0,7))continue;
    const name=plan.payee.trim().toLocaleLowerCase('de');
    if(name.length<4)continue;
    const matches=debits.filter(r=>r.category===plan.category&&r.amount<plan.amount&&
      r.booking.payee.trim().toLocaleLowerCase('de')===name&&Math.abs(Date.parse(r.date)-Date.parse(plan.date))<=5*86400000);
    if(matches.length!==1)continue;
    const row=matches[0];
    candidates.set(row,candidates.has(row)?null:plan);
  }
  for(const [row,plan] of candidates)if(plan){
    row.possibleAmount=plan.amount;
    row.status='issue';
    plan.possibleDate=row.date;
  }
}

export function calendarData(state,report,account,bank){
  const {today}=report;
  const bookings=accountBookings(state,account,today);
  // Extend only the calendar. Do not change the user's configured forecast horizon.
  const full=report.settings.horizon===365?report:forecast({...state,forecast:{...state.forecast,horizon:365}},bank,{today,account});
  const entries=calendarEntries(bookings,full.events,today);
  const first=entries[0]?.date.slice(0,7);
  const current=today.slice(0,7);
  return {entries,first:first&&first<current?first:current,last:calendarLast(today),today};
}

export function monthPayments(entries,key,filter='all'){
  const days=Array.from({length:daysInMonth(key)},()=>[]);
  let paid=0,open=0,income=0,issues=0;
  for(const row of entries){
    if(!row.date.startsWith(key+'-')||filter==='fixed'&&!row.fixed||filter==='pending'&&!row.planned)continue;
    const day=days[Number(row.date.slice(8))-1];
    if(!day)continue;
    day.push(row);
    if(row.status==='issue')issues++;
    if(row.amount>0){
      if(row.planned&&!row.overdue)income+=cents(row.amount);
    }else if(row.planned)open-=cents(row.amount);
    else paid-=cents(row.amount);
  }
  return {days,offset:monthOffset(key),paid:paid/100,open:open/100,income:income/100,issues};
}

// Explain the cash limit using the lowest projected balance through freeUntil.
// Only flows through that low point affect the limit. The current balance is
// the first candidate, so a future credit cannot inflate today's spending power.
export function cashBreakdown(report){
  if(report.current==null)return null;
  let low=cents(report.current),through=null;
  for(const point of report.points){
    if(point.date>report.freeUntil)break;
    if(cents(point.balance)<low){low=cents(point.balance);through=point.date;}
  }
  let fixed=0,other=0,credits=0;
  for(const e of report.events){
    if(!through||e.status!=='planned'||e.date<report.today||e.date>through)continue;
    if(e.amount>0)credits+=cents(e.amount);
    else if(e.type==='fixed')fixed-=cents(e.amount);
    else other-=cents(e.amount);
  }
  return {through,fixed:fixed/100,other:other/100,credits:credits/100};
}
