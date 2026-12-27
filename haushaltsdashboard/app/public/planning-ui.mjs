import {bookingIcon,planIcon} from './booking-icons.mjs';
import {cents} from './finance.mjs';
import {addDays} from './forecast.mjs';
import {goalPlan,simulatePurchase,validatePlanning} from './planning.mjs';

const $=id=>document.getElementById(id);
const currency=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const eur=value=>value==null?'–':currency.format(value);
const date=iso=>iso.split('-').reverse().join('.');
const month=key=>key?new Date(key+'-01T12:00Z').toLocaleString('de-DE',{month:'short',year:'numeric',timeZone:'UTC'}):'nach 9999';
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function row(name,detail,value){
  const box=el('div',null,'today-row'),title=el('span',name);
  if(detail)title.append(el('small',detail));
  box.append(title,el('b',value));
  return box;
}
function metric(label,value){
  const box=el('div');
  box.append(el('span',label),el('strong',eur(value),value<0?'negative':''));
  return box;
}
function describe(g){
  if(!g.remaining)return 'Ziel erreicht';
  return 'Nötig '+eur(g.required)+'/Monat · '+(g.required===g.rate?'':'Mit '+eur(g.rate)+'/Monat ')+
    (g.late?'Ziel verspätet im ':'Voraussichtlich ')+month(g.expected);
}
function goalRow(g,state){
  const box=row(g.name,eur(g.saved)+' von '+eur(g.target),Math.floor(g.progress)+' %');
  box.classList.add('with-icon');
  box.prepend(planIcon(g,state,'potted-plant'));
  const bar=el('progress');
  bar.max=100;bar.value=g.progress;bar.setAttribute('aria-label',g.name);
  box.append(bar);
  return box;
}
function reach(report){
  const {nextIncome,available,freeUntil,plan}=report;
  if(available===null)return 'Für die Reichweite fehlt der Kontostand.';
  if(report.current<report.protected)return 'Das aktuelle Guthaben liegt unter dem Schutzbetrag.';
  const period=nextIncome?'Bis zum Eingang am '+date(nextIncome.date):'Bis '+date(freeUntil)+' ohne geplanten Gehaltseingang';
  if(plan.shortfall&&plan.shortfall.date<=freeUntil)return 'Kontopuffer ab '+date(plan.shortfall.date)+' unterschritten.';
  if(plan.cash<0)return period+' fehlen für die Sparraten '+eur(-plan.cash)+'.';
  return period+' bleiben nach offenen Sparraten mindestens '+eur(plan.cash)+'.';
}

export function createPlanningUI({getState,save,refresh,view}){
  let report,index=null,simulated=false;
  const dialog=$('goal-dialog');
  function openGoals(){view('fixed');$('savings').scrollIntoView();}
  $('today-goals').onclick=$('plan-goals').onclick=openGoals;
  $('today-simulate').onclick=()=>{view('forecast');$('purchase').scrollIntoView();$('purchase-price').focus({preventScroll:true});};
  function edit(i){
    index=i;
    const g=getState().reserves[i]||{},p=g.payment?.month===report.budget.key?g.payment:null;
    $('goal-title').textContent=i===null?'Neues Sparziel':'Sparziel bearbeiten';
    $('reserve-name').value=g.name||'';
    $('reserve-target').value=g.target??'';
    $('reserve-saved').value=g.saved??0;
    $('reserve-rate').value=g.rate??'';
    $('reserve-due').value=g.due||'';
    $('goal-paid').value=p?.total??0;
    $('goal-booked').value=p?.booked??0;
    $('goal-included').checked=g.included!==false;
    $('goal-remove').hidden=i===null;
    preview();
    dialog.showModal();
    $('reserve-name').focus();
  }
  function preview(){
    const goal={name:$('reserve-name').value.trim(),target:Number($('reserve-target').value),
      saved:Number($('reserve-saved').value),due:$('reserve-due').value,included:$('goal-included').checked,
      rate:$('reserve-rate').value?Number($('reserve-rate').value):null,
      payment:{month:report.budget.key,total:Number($('goal-paid').value),booked:Number($('goal-booked').value)}};
    const invalid=validatePlanning({reserves:[goal]});
    const message=$('goal-info');
    message.textContent=invalid?'Gib Ziel, Sparstand und Zielmonat ein. Der gebuchte Teil darf die Monatszahlung und diese den Sparstand nicht übersteigen.':
      describe(goalPlan(goal,report.budget.key));
    return invalid?null:goal;
  }
  $('reserve-form').oninput=preview;
  $('goal-add').onclick=()=>edit(null);
  $('goal-close').onclick=()=>dialog.close();
  function commit(){dialog.close();save();refresh();}
  $('goal-remove').onclick=()=>{
    if(index!==null&&confirm('Sparziel wirklich entfernen? Die Buchungen bleiben erhalten.')){
      getState().reserves.splice(index,1);commit();
    }
  };
  $('reserve-form').onsubmit=e=>{
    e.preventDefault();
    const goal=preview();
    if(!goal)return;
    const goals=getState().reserves;
    goals[index??goals.length]=goal;
    commit();
  };
  const deposit=$('deposit-dialog');
  function openDeposit(i,g){
    index=i;
    $('deposit-title').textContent=g.name+' · Einzahlung';
    $('deposit-form').reset();
    $('deposit-value').max=g.remaining;
    $('deposit-value').value=g.open||'';
    deposit.showModal();
  }
  $('deposit-close').onclick=()=>deposit.close();
  $('deposit-form').onsubmit=e=>{
    e.preventDefault();
    const g=getState().reserves[index],month=report.budget.key;
    const paid=g.payment?.month===month?g.payment:{total:0,booked:0};
    const value=cents($('deposit-value').value);
    g.payment={month,total:(cents(paid.total)+value)/100,
      booked:(cents(paid.booked)+($('deposit-booked').checked?value:0))/100};
    g.saved=(cents(g.saved)+value)/100;
    deposit.close();save();refresh();
  };
  function renderGoals(goals){
    const cards=$('reserve-list'),summary=$('goal-preview');
    cards.replaceChildren();summary.replaceChildren();
    if(!goals.length){
      cards.append(el('p','Noch kein Sparziel angelegt.','sub'));
      summary.append(el('p','Lege ein Sparziel an, um die monatliche Rate zu berechnen.','note'));
    }
    goals.forEach((g,i)=>{
      const card=el('div',null,'goal-card'),button=el('button','Bearbeiten','btn small');
      button.onclick=()=>edit(i);
      button.setAttribute('aria-label',g.name+' bearbeiten');
      const info=el('p',describe(g),g.late?'plan-warning':'note');
      const actions=el('div',null,'goal-actions');
      if(g.remaining){
        const add=el('button','Einzahlung','btn small');
        add.onclick=()=>openDeposit(i,g);
        actions.append(add);
      }
      actions.append(button);
      card.append(goalRow(g,getState()),info,el('p','Ziel '+month(g.due)+' · '+(g.included?'Diesen Monat offen '+eur(g.open):'Vom Budget ausgenommen'),'sub'),actions);
      cards.append(card);
      if(i<3)summary.append(goalRow(g,getState()));
    });
    if(goals.length>3)summary.append(el('p','Weitere Sparziele · '+(goals.length-3),'note'));
  }
  function renderProjection(){
    const box=$('projection'),months=new Map();
    box.replaceChildren();
    for(const point of report.points){
      const key=point.date.slice(0,7);
      const low=Math.min(point.balance,months.get(key)?.low??Infinity);
      months.set(key,{low,end:point.balance,date:point.date});
    }
    for(const [key,p] of months){
      const item=row(month(key),'Tiefstand '+eur(p.low)+' · Stand am '+date(p.date),eur(p.end));
      item.classList.toggle('over-limit',p.low<report.protected);
      box.append(item);
    }
    $('plan-months').hidden=!months.size;
  }
  function simulate(){
    const box=$('purchase-result');box.replaceChildren();
    if(!simulated)return;
    const result=simulatePurchase(report,Number($('purchase-price').value),$('purchase-date').value);
    if(!result){box.append(el('p','Wähle ein Datum innerhalb der Prognose und prüfe den Kontostand.','plan-warning'));return;}
    const summary=el('div',null,'month-metrics');
    summary.append(metric('Konto am '+date(report.end),report.endBalance),metric('Mit Kauf am Prognoseende',result.end),
      metric('Tief ab Kaufdatum',result.low),metric('Aktueller Spielraum nach Kauf',result.rest));
    const message=result.breach?'Schutzbetrag am '+date(result.breach)+' unterschritten.':
      'Der Kontopuffer bleibt ab Kaufdatum bei den geplanten Zahlungen erhalten.';
    box.append(summary,el('p',message+(result.rest<0?' Das verfügbare Budget wird überschritten.':
      result.rest===null?' Für den Kaufmonat liegt kein aktuelles Ausgabenbudget vor.':''),result.breach||result.rest<0?'plan-warning':'note'));
  }
  $('purchase-form').onsubmit=e=>{e.preventDefault();simulated=true;simulate();};
  $('purchase-form').onreset=$('purchase-form').oninput=()=>{simulated=false;simulate();};
  function render(next){
    report=next;
    const {plan:p,budget,today,end,points}=report;
    $('plan-free').textContent=eur(p.free);
    $('plan-day').textContent=eur(p.daily);
    $('plan-week').textContent=eur(p.weekly);
    $('plan-week-label').textContent=p.days===1?'Heute':'Für '+Math.min(7,p.days)+' Tage';
    $('spend-label').textContent=p.free<0?'Fehlbetrag':p.cash===null?'Vorläufig verfügbar':'Frei verfügbar';
    $('plan-free').classList.toggle('over-limit',p.free<0);
    $('plan-until').textContent=p.free===null?'Für das Tagesbudget fehlt dein Monatsnetto.':
      'Bis '+date(p.until)+' · '+p.days+(p.days===1?' Tag':' Tage')+' inkl. heute';
    $('spend-reason').textContent=p.free===null?'':p.cash===null?'Nur Monatsbudget · Kontostand fehlt.':
      (p.cash<p.monthly?'Begrenzt durch den Kontostand nach Terminen, Puffer und Sparraten.':
      'Begrenzt durch das Monatsbudget nach Rücklagen.')+
      (report.balance?.date<addDays(today,-3)?' Kontostand bitte prüfen.':'');
    $('plan-reach').textContent=reach(report);
    $('plan-reach').classList.toggle('plan-warning',p.cash<0);
    renderGoals(p.goals);
    const large=$('large-preview');
    large.replaceChildren();
    for(const e of p.large){
      const item=row(e.name,(e.originalDate<today?'Offen seit ':'')+date(e.originalDate)+(e.estimated?' · geschätzt':''),eur(e.amount));
      item.classList.add('with-icon');
      item.prepend(bookingIcon({payee:e.name,category:e.category,amount:e.amount},getState()));
      large.append(item);
    }
    if(!p.large.length)large.append(el('p','Keine offenen Zahlungen mit Termin.','note'));
    $('plan-breakdown').replaceChildren(metric('Sparziele im Monatsbudget',p.reserved),metric('Offene Einmalzahlungen',p.once),
      metric('Monatsrest danach',p.monthly),metric('Frei bis '+date(p.until),p.free));
    $('plan-explain').textContent='Monatsrest '+eur(budget.remaining)+' abzüglich Sparraten und einmaliger Ausgaben. '+
      (p.cash===null?'Ohne Kontostand ist das ein vorläufiger Wert.':'Der Kontostand nach Puffer, Terminen und offenen Sparraten begrenzt den Betrag auf '+eur(p.cash)+'.')+
      ' Für '+p.days+(p.days===1?' Tag':' Tage')+' sind das '+eur(p.daily)+' pro Tag. Davon bezahlst du auch laufende Einkäufe.';
    const annual=budget.rows.filter(r=>r.annual!=null);
    $('annual-label').textContent='Jahresrücklagen · '+eur(annual.reduce((n,r)=>n+cents(r.amount),0)/100)+' pro Monat';
    $('annual-list').replaceChildren(el('p',annual.length?'Bereits in den Verpflichtungen enthalten. Der volle Rechnungsbetrag zählt im Kontoverlauf zum Zahlungstermin.':'Lege eine jährliche Zahlung unter Fixkosten oder Verträge an.','note'));
    for(const r of annual){
      const line=row(r.name,eur(r.annual)+' jährlich · '+(r.anchor?'Fällig im Monat '+r.anchor:'Fälligkeitsmonat fehlt'),eur(r.amount)+'/Monat');
      line.classList.add('with-icon');
      line.prepend(planIcon(r,getState()));
      $('annual-list').append(line);
    }
    const field=$('purchase-date');
    field.min=today;field.max=end;field.defaultValue=today;
    $('purchase-form').querySelector('[type=submit]').disabled=!points.length;
    $('purchase-note').textContent=points.length?'Simulation bis '+date(end)+' ohne Buchung. Im Kontoverlauf zählen nur terminierte Zahlungen. Der aktuelle Spielraum berücksichtigt zusätzlich Sparraten.':'Ergänze zuerst einen Kontostand in den Planungseinstellungen.';
    renderProjection();simulate();
  }
  return {render};
}
