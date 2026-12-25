import {bookingIcon,merchantKey} from './booking-icons.mjs';
import {shiftMonth} from './finance.mjs';
import {calendarData,dayKey,monthPayments} from './payments.mjs';

const $=id=>document.getElementById(id);
const money=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const eur=value=>money.format(value);
const format=(iso,options)=>new Date(iso+'T12:00Z').toLocaleDateString('de-DE',{...options,timeZone:'UTC'});
const fullDate=iso=>format(iso,{weekday:'long',day:'numeric',month:'long'});
const labels={paid:'Gebucht',open:'Offen',issue:'Prüfen',income:'Erwarteter Eingang'};
const dayLabels=['Mo','Di','Mi','Do','Fr','Sa','So'];
function el(tag,cls,text){
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(text!=null)node.textContent=text;
  return node;
}
function icon(row,state){
  if(row.booking)return bookingIcon(row.booking,state);
  const b={payee:row.name,category:row.category,amount:row.amount};
  if(!merchantKey(b,state))b.payee=row.payee;
  return bookingIcon(b,state);
}
function description(row){
  if(row.possibleAmount)return 'Mögliche Erhöhung · geplant '+eur(row.possibleAmount)+' · Zuordnung offen';
  if(row.possibleDate)return 'Höhere Abbuchung am '+row.possibleDate.split('-').reverse().join('.')+' prüfen · noch eingeplant';
  if(row.extra)return eur(row.extra)+' mehr als geplant';
  if(row.overdue)return row.amount>0?'Eingang überfällig · nicht eingerechnet':'Überfällig · noch eingeplant';
  return row.planned?labels[row.status]+(row.estimated?' · geschätzt':''):row.amount>0?'Eingegangen':'Abgebucht';
}
export function setupPayments({getState,getAccount,getBank,openBooking}){
  const dialog=$('payments-dialog'),grid=$('payments-grid'),filter=$('payments-filter');
  const panel=$('payments-detail'),prev=$('payments-prev'),next=$('payments-next');
  let report,state,data,key,month,selected;
  function showDay(date){
    selected=date;
    for(const button of grid.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.date===date));
    const rows=month.days[Number(date.slice(8))-1];
    const title=el('h3',null,fullDate(date));
    panel.replaceChildren(title);
    if(!rows.length)panel.append(el('p','payments-note','Keine Zahlungen in dieser Auswahl.'));
    for(const row of rows){
      const line=el(row.booking?'button':'div','payment-line');
      const info=el('span'),value=el('b',row.amount>0?'payment-positive':'',eur(row.amount));
      info.append(el('strong',null,row.name));
      if(row.category&&row.category!==row.name)info.append(el('small',null,row.category));
      info.append(el('span','payment-status '+row.status,description(row)));
      for(const plan of row.plans||[]){
        const due=plan.originalDate;
        if(row.extra||due!==date||row.plans.length>1)info.append(el('small',null,plan.name+' · geplant am '+due.split('-').reverse().join('.')+' · '+eur(plan.amount)));
      }
      line.append(icon(row,state),info,value);
      if(row.booking){
        line.title='Buchungsdetails öffnen';
        line.onclick=()=>openBooking(row.booking);
      }
      panel.append(line);
    }
    panel.scrollTop=0;
  }
  function render(preferred){
    month=monthPayments(data.entries,key,filter.value);
    $('payments-month').textContent=format(key+'-01',{month:'long',year:'numeric'});
    prev.disabled=key<=data.first;next.disabled=key>=data.last;
    const past=key<data.today.slice(0,7);
    $('payments-context').textContent=past?'Vergangener Monat · nur tatsächlich gebuchte Zahlungen.':
      'Termine laut Planung. Ausgeschlossene Posten und Budgets ohne Fälligkeit bleiben außen vor.';
    const metrics=$('payments-metrics');metrics.replaceChildren();
    const figures=[['Abgebucht',eur(month.paid),'paid'],['Noch offen',eur(month.open),'open'],['Erwartete Eingänge',eur(month.income),'income'],['Prüfen',month.issues,'issue']];
    for(const [label,value,status] of figures){
      const box=el('div',status);
      box.append(el('span','payment-status',label),el('strong',null,value));
      metrics.append(box);
    }
    grid.replaceChildren();
    for(const name of dayLabels)grid.append(el('span','weekday',name));
    for(let i=0;i<month.offset;i++)grid.append(el('span','payment-gap'));
    month.days.forEach((rows,index)=>{
      const date=dayKey(key,index+1),button=el('button','payment-day');
      button.dataset.date=date;
      if(date===data.today)button.setAttribute('aria-current','date');
      const heading=el('span','payment-number',index+1);
      const statuses=[...new Set(rows.map(r=>r.status))];
      const marks=el('span','payment-marks');
      for(const status of statuses)marks.append(el('i',status));
      heading.append(marks);
      const icons=el('span','payment-icons');
      for(const row of rows.slice(0,2))icons.append(icon(row,state));
      if(rows.length>1)icons.append(el('small',null,rows.length));
      button.append(heading,icons);
      const summary=rows.map(r=>r.name+' '+eur(r.amount)+' · '+description(r)).join(', ');
      button.setAttribute('aria-label',fullDate(date)+' · '+(summary||'Keine Zahlungen'));
      if(summary)button.title=summary;
      button.onclick=()=>{
        showDay(date);
        if(matchMedia('(max-width:760px)').matches)panel.scrollIntoView({block:'start'});
      };
      grid.append(button);
    });
    const first=month.days.findIndex(rows=>rows.length);
    showDay(preferred||dayKey(key,first<0?1:first+1));
  }
  function move(amount){
    key=shiftMonth(key,amount);
    render(key===data.today.slice(0,7)?data.today:null);
  }
  prev.onclick=()=>move(-1);next.onclick=()=>move(1);
  $('payments-today').onclick=()=>{key=data.today.slice(0,7);render(data.today)};
  filter.onchange=()=>render(null);
  $('payments-close').onclick=()=>dialog.close();
  function open(date=report.today){
    state=getState();data=calendarData(state,report,getAccount(),getBank());
    key=date.slice(0,7);filter.value='all';render(date);
    dialog.showModal();$('payments-scroll').scrollTop=0;
  }
  $('payments-open').onclick=$('payments-plan-open').onclick=()=>open();
  dialog.onclose=()=>{data=month=state=null;grid.replaceChildren();panel.replaceChildren()};
  function update(current){
    report=current;
    if(dialog.open){
      state=getState();data=calendarData(state,report,getAccount(),getBank());
      render(selected);
    }
  }
  return {update,open};
}
