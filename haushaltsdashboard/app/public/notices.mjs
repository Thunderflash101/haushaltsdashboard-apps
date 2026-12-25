import {contractTerm} from './contracts.mjs';
import {addDays} from './forecast.mjs';
import {isOther,isReview} from './booking-tools.mjs';

const money=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const date=iso=>iso.split('-').reverse().join('.');
const groups={bank:'Bank & Konto',budget:'Budgets',booking:'Buchungen',contract:'Verträge',price:'Preischeck'};
const levels=['Dringend','Zu prüfen','Im Blick'];
const $=id=>document.getElementById(id);

// Each notice represents one action. Its amount or booking count is separate.
export function collectNotices(report,state,limits,bank={},now=Date.now(),prices=null){
  const items=[];
  const add=(level,group,title,detail,value,target,key)=>
    items.push({level,group,title,detail,value,target,key});
  const {today,budget}=report;
  const until=Date.parse(bank.validUntil);
  if(Number.isFinite(until)&&until<=now+7*86400000){
    const expired=until<=now;
    const when=new Date(until).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'short',timeStyle:'short'});
    add(expired?0:1,'bank',expired?'Bankfreigabe abgelaufen':'Bankfreigabe läuft aus',when,'Zur Bank','bank','valid-until');
  }
  if(bank.failed)add(0,'bank','Bankverbindung prüfen','Letzter Abruf oder Verbindungsaufbau fehlgeschlagen','Zur Bank','bank','message');
  if(report.available<0)add(0,'bank','Konto prüfen','Fehlbetrag bis '+date(report.freeUntil),money.format(report.available),'forecast','forecast-free');
  const gap=report.plan?.shortfall;
  if(gap&&gap.date>report.freeUntil)add(1,'bank','Engpass in der Prognose','Schutzbetrag am '+date(gap.date)+' unterschritten',money.format(gap.free),'forecast','forecast-low');
  if(report.plan?.free<0&&report.available>=0&&budget.remaining>=0)add(0,'budget','Rücklagen prüfen','Nach Sparraten und Einmalzahlungen fehlen',money.format(-report.plan.free),'forecast','plan-summary');
  if(budget.remaining<0)add(0,'budget','Monatsbudget überschritten','Nach Ausgaben und Anlagen',money.format(-budget.remaining),'forecast','month-room-remaining');
  for(const r of limits){
    if(r.over>0)add(1,'budget',r.category,'Über dem Monatslimit'+(r.scheduled?' inkl. geplanter Zahlungen':''),money.format(r.over),'budget',r.category);
    else if(r.target>0&&Math.round(r.remaining*100)*5<=Math.round(r.target*100))
      add(2,'budget',r.category,'Mindestens 80 % verplant',money.format(r.remaining)+' übrig','budget',r.category);
  }
  const terms=(state.contracts||[]).map(c=>({name:c.name,...contractTerm(c,today)}))
    .filter(t=>['soon','missed'].includes(t.alert)).sort((a,b)=>a.days-b.days);
  for(const t of terms)add(t.days<=7?0:1,'contract',t.name,
    t.days<0?'Kündigungsfrist verstrichen':t.days===0?'Kündigungsfrist heute':'Kündigungsfrist',date(t.deadline),'contract',t.name);
  const pending=state.bankReview?.length;
  if(pending)add(1,'bank','Import prüfen','Mögliche doppelte Buchungen',String(pending),'bank','review-count');
  const reviews=state.bookings.filter(isReview).length;
  if(reviews)add(1,'booking','Buchungen prüfen','Alle Monate',String(reviews),'bookings','review');
  if(budget.contributionOpen>0)add(1,'budget','Kostenbeteiligung','Von '+(state.people?.second||'Person 2')+' noch offen',
    money.format(budget.contributionOpen),'forecast','month-room-contribution');
  const other=state.bookings.filter(isOther).length;
  if(other)add(1,'booking','Sonstiges zuordnen','Alle Monate',String(other),'bookings','other');
  if(!budget.incomeKnown)add(1,'budget','Monatsnetto fehlt','Restbudget noch nicht berechenbar','Eintragen','income');
  if(!report.balance)add(2,'bank','Kontostand fehlt','Prognose vervollständigen','Einrichten','forecast','forecast-settings');
  else if(report.balance.date<addDays(today,-3))add(2,'bank','Kontostand prüfen','Basis vom '+date(report.balance.date),'Aktualisieren','forecast','forecast-settings');
  if(prices){
    const increases=prices.changes.filter(r=>r.kind==='up');
    const review=prices.changes.filter(r=>r.kind==='review');
    const missing=prices.missing;
    if(increases.length)add(1,'price',increases.length===1?increases[0].name+' ist teurer':increases.length+' wiederholte Erhöhungen',
      'Mehrkosten auf ein Jahr gerechnet',money.format(prices.annual/100),'prices','up');
    if(missing.length)add(1,'price','Abbuchung prüfen',missing.length===1?missing[0].name+' · fällig am '+date(missing[0].originalDate):missing.length+' fällige Zahlungen ohne Treffer','Öffnen','prices','review');
    if(review.length)add(2,'price','Abweichenden Betrag prüfen',review.length===1?review[0].name:review.length+' Zahlungsreihen','Vergleichen','prices','review');
    if(prices.signals.length)add(2,'price','Auffällige Ausgaben',prices.signals[0].category+' über dem Vergleichswert','Ansehen','prices','flex');
  }
  return items.sort((a,b)=>a.level-b.level);
}

function textNode(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}

export function renderNotices(items,open,row){
  const dialog=$('notice-center'),filter=$('notice-filter'),list=$('notice-list');
  const count=items.length;
  $('notice-count').textContent=count;
  $('notice-open').setAttribute('aria-label','Hinweiszentrale, '+count+' offen');
  $('notice-open').classList.toggle('urgent',items.some(item=>item.level===0));
  const select=item=>{
    if(dialog.open)dialog.close();
    open(item);
  };
  const makeRow=item=>row(item.title,item.detail,item.value,()=>select(item),item.level===0||item.target==='budget'&&item.level===1);
  const preview=$('today-alerts');
  preview.replaceChildren(...items.slice(0,3).map(makeRow));
  if(!count)preview.append(textNode('p','Keine offenen Hinweise.'));
  const more=$('notice-all');
  more.textContent='Alle Hinweise ('+count+')';
  function draw(){
    const visible=items.filter(item=>filter.value==='all'||item.group===filter.value);
    list.replaceChildren();
    for(const [level,title] of levels.entries()){
      const rows=visible.filter(item=>item.level===level);
      if(!rows.length)continue;
      const heading=textNode('h3',title+' · '+rows.length);
      heading.className='notice-level level-'+level;
      list.append(heading,...rows.map(makeRow));
    }
    if(!visible.length)list.append(textNode('p',count?'Keine Hinweise in diesem Bereich.':'Keine offenen Hinweise.'));
  }
  function show(){
    filter.replaceChildren(new Option('Alle Bereiche ('+count+')','all'));
    for(const [id,label] of Object.entries(groups)){
      const n=items.filter(item=>item.group===id).length;
      if(n)filter.add(new Option(label+' ('+n+')',id));
    }
    draw();
    dialog.showModal();
    list.scrollTop=0;
  }
  filter.onchange=()=>{draw();list.scrollTop=0;};
  $('notice-open').onclick=more.onclick=show;
  $('notice-close').onclick=()=>dialog.close();
  if(dialog.open)draw();
}
