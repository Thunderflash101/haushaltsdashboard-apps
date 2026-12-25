import {cashBreakdown} from './payments.mjs';
import {bookingIcon} from './booking-icons.mjs';
import {collectNotices,renderNotices} from './notices.mjs';
import {addDays,isoDate} from './forecast.mjs';

const $=id=>document.getElementById(id);
const money=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const eur=value=>value==null?'–':money.format(value);
const date=iso=>iso.split('-').reverse().join('.');
const month=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'Europe/Berlin'});
const syncTime=new Intl.DateTimeFormat('de-DE',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Berlin'});

export function setupNavigation(view){
  $('today-history').open=!matchMedia('(max-width:740px)').matches;
  const dialog=$('more-dialog');
  const mobile=matchMedia('(max-width:740px)');
  const theme=$('theme-mode').closest('label');
  const positionTheme=()=>document.querySelector(mobile.matches?'.more-items':'.top-tools').append(theme);
  positionTheme();
  mobile.addEventListener('change',positionTheme);
  $('more-open').onclick=()=>dialog.showModal();
  $('more-close').onclick=()=>dialog.close();
  for(const button of document.querySelectorAll('.nav [data-view]')){
    button.onclick=()=>view(button.dataset.view);
  }
  dialog.addEventListener('click',event=>{
    const item=event.target.closest('.more-items button,.more-items a');
    if(!item)return;
    dialog.close();
    if(item.dataset.destination)view(item.dataset.destination);
  },true);
}

function element(tag,text){
  const el=document.createElement(tag);
  if(text!=null)el.textContent=text;
  return el;
}

function row(title,note,value,action,warning=false){
  const line=element(action?'button':'div');
  line.className='today-row';
  if(action){
    line.type='button';
    line.onclick=action;
  }
  const label=element('span',title);
  if(note)label.append(element('small',note));
  line.append(label,element('b',value));
  line.classList.toggle('over-limit',warning);
  return line;
}

function renderBudget(m,{view,editIncome}){
  const negative=m.remaining<0;
  $('today-label').textContent=negative?'Monatsbudget überschritten':'Vom Monatsbudget übrig';
  $('today-rest').textContent=eur(m.remaining);
  $('today-rest').classList.toggle('over-limit',negative);
  const ratio=m.available>0?Math.max(0,Math.round(m.remaining/m.available*100)):null;
  $('today-progress').hidden=ratio===null;
  $('today-progress').value=ratio??0;
  $('today-percent').textContent=ratio===null?'Monatsbudget':ratio+' % übrig';
  $('forecast-preview-value').textContent=eur(m.available);
  $('today-note').textContent=!m.incomeKnown?'Dein Monatsnetto fehlt noch.':
    m.people.joern.source.includes('geschätzt')?'Mit geschätztem Einkommen.':'Nach gebuchten Ausgaben und Anlagen.';
  $('today-details').hidden=!m.incomeKnown;
  $('today-calculation').replaceChildren(
    row('Netto & Eingänge','',eur(m.income)),
    row('Verpflichtungen','',eur(m.obligations)),
    row('Flexible Ausgaben','',eur(m.spentFlexible)),
    row('Anlagen','',eur(m.spentOther))
  );
  const action=$('forecast-preview-open');
  action.textContent=m.incomeKnown?'Planung öffnen →':'Monatsnetto eintragen →';
  action.onclick=m.incomeKnown?()=>view('forecast'):editIncome;
}

function renderAccount(report,go){
  const {today,balance,current,settings,events,freeUntil,available}=report;
  const box=$('today-balance');
  const source=settings.balanceSource==='manual'?'Manuell':'Bank';
  const stale=balance&&balance.date<addDays(today,-3);
  box.replaceChildren(balance?
    row('Kontostand',source+' · Basis vom '+date(balance.date)+(stale?' · bitte prüfen':''),eur(current),()=>go('forecast-current'),stale||current<0):
    row('Kontostand fehlt','Bankdaten aktualisieren oder manuell ergänzen','Einrichten',()=>go('forecast-settings')));
  const upcoming=events.filter(e=>e.status==='planned'&&e.date>=today&&e.date<addDays(today,7));
  box.append(element('h3','Nächste 7 Tage'));
  for(const e of upcoming.slice(0,3)){
    const when=e.originalDate<today?'Offen seit '+date(e.originalDate):date(e.date);
    const dayIndex=report.points.findIndex(point=>point.date===e.date);
    box.append(row(e.name,when+(e.estimated?' · geschätzt':''),eur(e.amount),()=>{
      if(dayIndex<0)return go('forecast-events');
      $('forecast-day').value=dayIndex;
      $('forecast-day').dispatchEvent(new Event('input'));
      go('forecast-day-detail');
    }));
  }
  if(!upcoming.length)box.append(element('small','Keine Zahlungen mit Termin eingeplant.'));
  if(upcoming.length>3)box.append(row('Weitere Zahlungen','',String(upcoming.length-3),()=>go('forecast-events')));
  if(balance)box.append(row(available<0?'Geplanter Fehlbetrag':'Nach Terminzahlungen',
    'Bis '+date(freeUntil)+' · Puffer berücksichtigt',eur(available),()=>go('forecast-free'),available<0));
}

function renderLimits(limits,openBudget,go){
  const box=$('today-budgets');
  box.replaceChildren();
  for(const r of limits.slice(0,4)){
    const note=(r.over>0?eur(r.over)+' darüber':eur(r.remaining)+' übrig')+
      (r.carry?' · '+eur(r.carry)+' Übertrag':'')+
      (r.scheduled?' · inkl. '+eur(r.scheduled)+' geplant':'');
    const line=row(r.category,note,eur(r.spent)+' / '+eur(r.target),()=>openBudget(r.category),r.over>0);
    const bar=element('progress');
    bar.setAttribute('aria-label','Verplant für '+r.category);
    bar.max=r.target;
    bar.value=Math.max(0,r.spent)+r.scheduled;
    line.append(bar);
    box.append(line);
  }
  box.append(row(limits.length?'Alle Budgets':'Budget anlegen','','Planung',()=>go('flex-plan')));
}

export function renderToday(report,state,actions){
  const {budget:m,today}=report;
  const {view,openBudget,openTodayBookings,openBooking,bankNotice}=actions;
  const go=id=>{
    view('forecast');
    const target=$(id);
    if(target.tagName==='DETAILS')target.open=true;
    target.scrollIntoView({block:'center'});
  };
  const last=new Date(state.bankImportAt||'');
  const period=month.format(new Date(today+'T12:00:00Z'))+
    (Number.isFinite(last.getTime())?' · Bankabruf '+syncTime.format(last):'');
  $('overview').dataset.period=period;
  if($('overview').classList.contains('active'))$('page-sub').textContent=period;
  renderBudget(m,actions);
  if(m.incomeKnown&&report.plan){
    const p=report.plan;
    const info=$('today-calculation'),cash=cashBreakdown(report);
    info.append(row('Sparraten im Monatsbudget','',eur(p.reserved)),row('Offene Einmalzahlungen','',eur(p.once)),
      row('Monatsrest danach','',eur(p.monthly)));
    if(cash){
      info.append(element('h3','Kontoprüfung bis '+date(report.freeUntil)),
        row('Kontostand heute',cash.through?'Tiefster Stand am '+date(cash.through):'Heutiger Stand ist die Untergrenze',eur(report.current)));
      if(cash.credits)info.append(row('Eingänge bis zum Tiefstand','',eur(cash.credits)));
      info.append(row('Offene Fixkosten','Bis zum Tiefstand',eur(-cash.fixed||0)));
      if(cash.other)info.append(row('Weitere Zahlungen','Bis zum Tiefstand',eur(-cash.other)));
      info.append(row('Geschütztes Guthaben','',eur(-report.settings.protectedBalance||0)),
        row('Sicherheitspuffer','',eur(-report.settings.buffer||0)),
        row('Offene Sparraten','',eur(-p.open||0)),
        row('Kontogrenze','Der kleinere Betrag aus Monatsrest und Kontogrenze gilt.',eur(p.cash)));
    }
  }
  renderAccount(report,go);
  const limits=report.flexibleMonths.find(x=>x.key===m.key).rows
    .filter(r=>r.source==='budget').sort((a,b)=>b.over-a.over||a.remaining/a.target-b.remaining/b.target);
  renderLimits(limits,openBudget,go);

  const notices=collectNotices(report,state,limits,bankNotice,Date.now(),actions.prices);
  renderNotices(notices,({target,key})=>{
    switch(target){
      case 'prices': return actions.prices.open(key);
      case 'forecast': return go(key);
      case 'budget': return openBudget(key);
      case 'bookings': return openTodayBookings(key);
      case 'bank': return location.assign('./#'+key);
      case 'contract': return actions.openContract(key);
      case 'income': view('overview');return actions.editIncome();
    }
  },row);

  const recent=$('today-bookings');
  recent.replaceChildren();
  const entries=[];
  state.bookings.forEach((b,index)=>{
    const day=isoDate(b);
    if(!day||day>today)return;
    const pos=entries.findIndex(entry=>entry.date<=day);
    if(pos<0&&entries.length===3)return;
    entries.splice(pos<0?entries.length:pos,0,{b,index,date:day});
    if(entries.length>3)entries.pop();
  });
  for(const {b,index} of entries){
    const item=row(b.payee||b.purpose||'Buchung',b.date+' · '+(b.splits?.length?'Aufgeteilt':b.category||'Sonstiges'),
      eur(b.amount),()=>openBooking(index));
    item.classList.add('with-icon');
    item.prepend(bookingIcon(b,state));
    recent.append(item);
  }
  recent.append(row('Alle Buchungen','',String(state.bookings.length),()=>openTodayBookings('all')));
}
