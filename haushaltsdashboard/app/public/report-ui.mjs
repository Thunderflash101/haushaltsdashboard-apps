import {berlinToday,cents,shiftMonth} from './finance.mjs';
import {reportMonths,monthlyReport,reportCSV} from './report.mjs';

const $=id=>document.getElementById(id);
const months=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'UTC'});
const monthLabel=key=>months.format(new Date(key+'-01T00:00:00Z'));
const currency=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const euro=value=>currency.format(value/100);
const signed=value=>(value>0?'+':'')+euro(value);
const costColor=value=>value>0?'rp-over':value<0?'rp-under':'';
const date=iso=>iso.split('-').reverse().join('.');
function el(tag,text,style){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(style)n.className=style;
  return n;
}
function metric(label,value){
  const box=el('div',label);
  box.append(el('strong',value));
  return box;
}
function section(title,detail){
  const block=el('section',null,'rp-section');
  block.append(el('h3',title));
  if(detail)block.append(el('p',detail,'rp-note'));
  return block;
}
function table(parent,labels){
  const grid=el('table',null,'rp-table');
  grid.setAttribute('aria-label',parent.querySelector('h3').textContent);
  const head=grid.createTHead(),body=grid.createTBody();
  const style=labels.length===4?'rp-row rp-budget':'rp-row';
  function append(values,header=false){
    const row=(header?head:body).insertRow();
    row.className=style+(header?' rp-label':'');
    for(const value of values){
      const cell=el(header?'th':'td');
      if(header)cell.scope='col';
      cell.append(value);
      row.append(cell);
    }
  }
  append(labels,true);
  parent.append(grid);
  return append;
}
function summary(r){
  const box=el('header',null,'rp-head');
  const label=el('div',null,'rp-meta');
  label.append(el('span','Haushaltsdashboard · Monatsbericht'),el('span',r.partial?'Laufender Monat':'Kalendermonat'));
  const info=(r.count===1?'1 Buchung':r.count+' Buchungen')+' · Letzte Buchung am '+date(r.last);
  box.append(label,el('h2',monthLabel(r.key)),el('p',info));
  const totals=el('div',null,'rp-totals');
  totals.append(metric('Kontoveränderung',signed(r.balance)),metric('Kontoeingänge',euro(r.incoming)),metric('Kontoabgänge',euro(r.outgoing)));
  if(r.balance<0)totals.firstChild.classList.add('rp-deficit');
  box.append(totals);
  return box;
}
function spending(r){
  const block=section('Konsum nach Erstattungen');
  const totals=el('div',null,'rp-split');
  totals.append(metric('Gesamt',euro(r.spending)),metric('Fixkosten',euro(r.fixed)),metric('Flexibel',euro(r.variable)));
  block.append(totals);
  const note='Inklusive möglicher Fixkosten. '+
    (r.refunded?euro(r.refunded)+' an Erstattungen bereits abgezogen.':'Geldanlagen und Umbuchungen zählen nicht zum Konsum.');
  block.append(el('p',note,'rp-note'));
  const prior=monthLabel(r.previous);
  const label=r.partial?' · jeweils bis Tag '+r.throughDay:'';
  const comparison=el('div',null,'rp-comparison');
  if(r.delta==null){
    comparison.append(el('strong','Kein Vergleich verfügbar'),el('p','Für '+prior+(r.partial?' bis Tag '+r.throughDay:'')+' fehlen Buchungen.'));
  }else{
    const change=!r.delta?'Konsum unverändert':euro(Math.abs(r.delta))+(r.delta>0?' mehr':' weniger')+' ausgegeben';
    comparison.append(el('strong',change,costColor(r.delta)),el('span',' gegenüber '+prior+label));
    const drivers=el('div',null,'rp-drivers');
    for(const [title,item] of [['Größter Anstieg',r.increase],['Größter Rückgang',r.decrease]]){
      if(item)drivers.append(metric(title,item.name+' '+signed(cents(item.delta))));
    }
    if(drivers.childElementCount)comparison.append(drivers);
  }
  block.append(comparison);
  return block;
}
function categories(r){
  const block=section('Konsum nach Kategorie',r.delta==null?'Für den Vormonat liegen keine vergleichbaren Daten vor.':'Änderung gegenüber dem Vormonat'+(r.partial?' bis zum '+r.throughDay+'. Tag.':'.'));
  const add=table(block,['Kategorie','Betrag','Änderung']);
  const maximum=r.categories.reduce((n,x)=>Math.max(n,Math.abs(x.value)),1);
  for(const x of r.categories){
    const name=el('span',x.name);
    const bar=el('i',null,'rp-bar');
    bar.style.width=Math.abs(x.value)/maximum*100+'%';
    if(x.value<0)bar.classList.add('rp-refund');
    name.append(bar);
    add([name,el('b',euro(x.value)),el('span',x.delta==null?'–':signed(x.delta),costColor(x.delta))]);
  }
  if(!r.categories.length)block.append(el('p','Kein Konsum gebucht.','rp-note'));
  if(r.categories.some(x=>x.value<0))block.append(el('p','Negative Beträge sind Erstattungsüberschüsse.','rp-note'));
  return block;
}
function budgets(r){
  const over=r.budgets.filter(x=>x.remaining<0).length;
  const block=section('Kategoriebudgets',over?over+' von '+r.budgets.length+' Budgets überschritten.':'Alle erfassten Budgets liegen im Rahmen.');
  const add=table(block,['Kategorie','Ausgaben','Limit','Übrig']);
  for(const b of r.budgets){
    const name=el('span',b.name);
    if(b.carry)name.append(el('small','inkl. '+euro(b.carry)+' Übertrag'));
    add([name,euro(b.value),euro(b.limit),el('b',euro(b.remaining),costColor(-b.remaining))]);
  }
  return block;
}
function movements(r){
  const block=section('Kontobewegungen','Ein- und Ausgänge vor Verrechnung der Erstattungen.');
  const add=table(block,['Art','Eingänge','Abgänge']);
  for(const f of r.flows)add([f.label,euro(f.incoming),euro(f.outgoing)]);
  return block;
}
function documentBody(r){
  const page=el('article',null,'rp-body');
  page.append(summary(r),spending(r),categories(r));
  if(r.budgets.length)page.append(budgets(r));
  page.append(movements(r));
  const notes=['Grundlage sind die erfassten Buchungen. Fehlende Umsätze können das Ergebnis verändern.'];
  if(r.reviews)notes.unshift(r.reviews===1?'Eine Buchung ist noch zu prüfen.':r.reviews+' Buchungen sind noch zu prüfen.');
  page.append(el('footer',notes.join(' '),'rp-note'));
  return page;
}

export function setupReport({getState,selected,openAnalysis}){
  const dialog=$('report-dialog'),select=$('report-month'),content=$('report-content');
  const paper=$('report-paper');
  let report=null,originalTitle=null;
  function draw(){
    report=monthlyReport(getState(),select.value);
    content.replaceChildren();
    paper.replaceChildren();
    for(const id of ['report-print','report-csv','report-analysis'])$(id).disabled=!report;
    if(report)content.append(documentBody(report));
    else content.append(el('p','Noch keine Buchungen vorhanden. Importiere zuerst Umsätze für deinen Monatsbericht.','rp-empty'));
    $('report-scroll').scrollTop=0;
  }
  function open(key){
    const today=berlinToday(),keys=reportMonths(getState().bookings,today);
    const lastMonth=shiftMonth(today.slice(0,7),-1);
    select.replaceChildren(...keys.map(k=>new Option(monthLabel(k),k)));
    select.disabled=!keys.length;
    if(!keys.length)select.add(new Option('Kein Monat verfügbar',''));
    select.value=keys.includes(key)?key:keys.includes(lastMonth)?lastMonth:keys[0]||'';
    draw();
    dialog.showModal();
  }
  $('report-open').onclick=()=>open(selected());
  $('report-today').onclick=()=>open();
  $('report-close').onclick=()=>dialog.close();
  select.onchange=draw;
  $('report-analysis').onclick=()=>{
    if(!report)return;
    const key=report.key;
    dialog.close();
    openAnalysis(key);
  };
  $('report-csv').onclick=()=>{
    if(!report)return;
    const url=URL.createObjectURL(new Blob([reportCSV(report)],{type:'text/csv;charset=utf-8'}));
    const link=el('a');
    link.download='Monatsbericht-'+report.key+'.csv';
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  // Print a separate, unconstrained copy. A scrollable modal can clip long reports.
  function beforePrint(){
    if(!dialog.open||!report)return;
    originalTitle??=document.title;
    document.title='Monatsbericht-'+report.key;
    paper.replaceChildren(content.firstElementChild.cloneNode(true));
    document.body.classList.add('report-printing');
  }
  function clearPrint(){
    document.body.classList.remove('report-printing');
    paper.replaceChildren();
    if(originalTitle!=null)document.title=originalTitle;
    originalTitle=null;
  }
  window.addEventListener('beforeprint',beforePrint);
  window.addEventListener('afterprint',clearPrint);
  dialog.addEventListener('close',()=>{clearPrint();content.replaceChildren();report=null;});
  $('report-print').onclick=()=>window.print();
}
