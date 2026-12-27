import {analyzeMonth,berlinToday,cents,compareMonths,monthKey,shiftMonth} from './finance.mjs';
import {isoDate} from './forecast.mjs';
import {budgetLimits} from './planning.mjs';
import {isReview} from './booking-tools.mjs';

const validMonth=key=>/^[1-9]\d{3}-(?:0[1-9]|1[0-2])$/.test(key);
export function reportMonths(bookings,today=berlinToday()){
  const keys=new Set();
  for(const b of bookings){
    const date=isoDate(b);
    if(date<=today&&validMonth(date.slice(0,7)))keys.add(date.slice(0,7));
  }
  return [...keys].sort().reverse();
}

export function monthlyReport(state,key,today=berlinToday()){
  const current=today.slice(0,7);
  if(!validMonth(key)||key>current)return null;
  const previous=shiftMonth(key,-1);
  // Only actual bookings up to today. No plan, bank credentials or unconfirmed matches.
  const actual=state.bookings.filter(b=>{
    const month=monthKey(b.date);
    return (month===key||month===previous)&&isoDate(b)<=today;
  });
  const rows=actual.filter(b=>monthKey(b.date)===key);
  if(!rows.length)return null;
  const partial=key===current;
  const comparison=compareMonths(actual,key,{today,sameDay:partial,spendingOnly:true});
  const throughDay=comparison.throughDay;
  const available=actual.some(b=>monthKey(b.date)===previous&&Number(b.date.slice(0,2))<=throughDay);
  const spend=comparison.current;
  const cash=analyzeMonth(rows,key);
  const gross={expense:0,investment:0,transfer:0};
  for(const part of cash.entries)gross[part.kind]+=cents(part.value);
  const flows=[
    {label:'Einnahmen / Konsum',incoming:cents(cash.earnedIncome),outgoing:gross.expense},
    {label:'Erstattungen',incoming:cents(cash.refunds),outgoing:0},
    {label:'Geldanlagen',incoming:cents(cash.investmentIn),outgoing:gross.investment},
    {label:'Umbuchungen',incoming:cents(cash.transfersIn),outgoing:gross.transfer}
  ];
  const categories=comparison.changes.filter(x=>available||x.now!==0)
    .map(x=>({name:x.name,value:cents(x.now),delta:available?cents(x.delta):null}))
    .sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name,'de'));
  const changes=available?comparison.changes.filter(x=>x.delta!==0):[];
  const limits=budgetLimits(state,key,current);
  const amounts=new Map(spend.categories);
  const budgets=[];
  for(const [name,base] of Object.entries(state.budgets||{})){
    const plan=limits.get(name);
    const carry=cents(plan?.carry||0);
    const limit=cents(plan?.base??base)+carry;
    if(!Number.isSafeInteger(limit)||limit<=0)continue;
    const value=cents(amounts.get(name)||0);
    budgets.push({name,limit,carry,value,remaining:limit-value});
  }
  budgets.sort((a,b)=>a.remaining-b.remaining||a.name.localeCompare(b.name,'de'));
  return {
    key,previous,partial,throughDay,count:rows.length,reviews:rows.filter(isReview).length,
    last:rows.reduce((last,b)=>isoDate(b)>last?isoDate(b):last,''),
    incoming:cents(cash.cashIncome),outgoing:cents(cash.cashExpense),balance:cents(cash.balance),
    spending:cents(spend.expense),fixed:cents(spend.yes)+cents(spend.maybe),variable:cents(spend.variable),
    refunded:gross.expense-cents(spend.expense),flows,categories,budgets,
    delta:available?cents(comparison.delta):null,
    increase:changes.find(x=>x.delta>0),decrease:changes.findLast(x=>x.delta<0)
  };
}

// A local, aggregated export. Treat all labels as text even if they look like formulas.
function csvCell(value){
  if(value==null)return '';
  if(typeof value==='number')return (value/100).toFixed(2).replace('.',',');
  const label=value.replace(/[\u0000-\u001f]/g,' ').trim();
  return '"'+(/^[=+@\-＝＋＠－]/u.test(label)?"'":'')+label.replaceAll('"','""')+'"';
}
export function reportCSV(r){
  const rows=[
    ['Monatsbericht',r.key],['Letzte Buchung',r.last],['Zeitraum',r.partial?'Laufender Monat bis Tag '+r.throughDay:'Kalendermonat'],
    ['Vergleich',r.delta==null?'Keine Vergleichsdaten':r.previous+(r.partial?' bis Tag '+r.throughDay:'')],
    ['Buchungen',String(r.count)],['Davon zu prüfen',String(r.reviews)],[],
    ['Kontobewegungen','Eingänge EUR','Abgänge EUR'],...r.flows.map(x=>[x.label,x.incoming,x.outgoing]),
    ['Gesamt',r.incoming,r.outgoing],['Kontoveränderung EUR',r.balance],[],
    ['Konsum nach Erstattungen EUR',r.spending],['Fixkosten inkl. möglicher Fixkosten EUR',r.fixed],
    ['Flexibel EUR',r.variable],['Abgezogene Erstattungen EUR',r.refunded],[],
    ['Konsum nach Kategorie','Betrag EUR','Differenz zum Vormonat EUR'],
    ...r.categories.map(x=>[x.name,x.value,x.delta]),[],
    ['Budget','Ausgaben EUR','Limit inkl. Übertrag EUR','Davon Übertrag EUR','Übrig EUR'],
    ...r.budgets.map(x=>[x.name,x.value,x.limit,x.carry,x.remaining])
  ];
  return '\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\r\n')+'\r\n';
}
