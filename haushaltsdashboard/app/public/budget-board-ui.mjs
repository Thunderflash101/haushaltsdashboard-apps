import {budgetBoard,budgetMonths,types} from './budget-board.mjs';
import {berlinToday} from './finance.mjs';
import {bookingIcon,planIcon} from './booking-icons.mjs';

const $=id=>document.getElementById(id);
const currency=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const money=n=>n==null?'–':currency.format(n/100);
const fmt=new Intl.DateTimeFormat('de-DE',{month:'long',year:'numeric',timeZone:'UTC'});
const short=new Intl.DateTimeFormat('de-DE',{month:'short',year:'2-digit',timeZone:'UTC'});
const month=(key,format=fmt)=>format.format(new Date(key+'-01T12:00Z'));
function el(tag,text,cls){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
const fallback={expense:'receipt',income:'euro-banknote',investment:'potted-plant',transfer:'clockwise-vertical-arrows'};
const icon=(r,state)=>planIcon({name:r.name,category:r.name},state,fallback[r.kind]);
const over=c=>c.remaining<0?'bb-over':'';
const status=c=>c.remaining==null?'–':c.remaining<0?money(-c.remaining)+' darüber':money(c.remaining)+' übrig';

const barAmount=new Intl.NumberFormat('de-DE');
const monthLabel=key=>['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'][Number(key.slice(5))-1];
const direction=d=>d==null?'none':d>0?'above':d<0?'below':'equal';
function difference(c){
  if(c.spent===null)return 'Keine Monatsdaten';
  if(c.delta===null)return 'Kein Vergleich';
  if(!c.delta)return 'Genau im Ø';
  return money(Math.abs(c.delta))+(c.delta>0?' über Ø':' unter Ø');
}
const badge=c=>el('span',difference(c),'bb-diff bb-'+direction(c.delta));
function sameDay(r,day){
  const avg=r.sameDayAverage;
  if(avg==null)return '';
  const d=r.current.spent-avg;
  return 'Bis zum '+day+'. · Ø '+money(avg)+' · '+(d===0?'gleich viel':money(Math.abs(d))+(d>0?' mehr':' weniger'));
}
function legend(model){
  const key=el('span',null,'bb-key');
  key.append(el('span',month(model.months.at(-1),short)+' – '+month(model.months[0],short)));
  if(model.priorCount)key.append(el('span','↓ Unter Ø','bb-below'),el('span','↑ Über Ø','bb-above'),el('span','Im Ø','bb-equal'));
  return key;
}

// Small charts are part of the row button. The expanded chart has one
// focusable button per month and keeps a fixed scale while inspecting months.
function bars(r,selected,choose){
  const plot=el('span',null,'bb-bars'+(choose?' bb-expanded':''));
  const values=r.cells.map(c=>c.spent??0);
  const low=Math.min(0,...values),high=Math.max(0,...values);
  const scale=100/(high-low||1);
  plot.style.setProperty('--zero',-low*scale+'%');
  if(r.average!==null){
    plot.classList.add('bb-has-avg');
    plot.style.setProperty('--mean',(r.average-low)*scale+'%');
  }
  if(!choose)plot.setAttribute('aria-hidden','true');
  else{
    plot.setAttribute('role','group');
    plot.setAttribute('aria-label','Monatsbeträge und Abweichung vom Durchschnitt');
  }
  for(const c of [...r.cells].reverse()){
    const item=el(choose?'button':'span',null,'bb-column bb-'+direction(c.delta));
    item.title=month(c.key)+' · '+(c.spent===null?'Keine Daten':money(c.spent)+' · '+difference(c));
    if(c.spent===null)item.append(el('span','–','bb-missing'));
    else{
      const bar=el('span',null,'bb-bar'+(c.spent<0?' bb-negative':''));
      bar.style.height=Math.abs(c.spent)*scale+'%';
      item.append(bar);
    }
    if(choose){
      item.setAttribute('aria-label',item.title);
      item.setAttribute('aria-pressed',String(c.key===selected));
      const caption=el('span',monthLabel(c.key),'bb-caption');
      caption.dataset.number=c.key.slice(-2);
      item.append(caption);
      if(r.cells.length<=6&&c.spent!==null){
        const label=c.spent%100?money(c.spent):barAmount.format(c.spent/100)+' €';
        const value=el('span',label,'bb-amount');
        if(label.length>8)value.classList.add('bb-long-amount');
        value.style.bottom=(Math.max(c.spent,0)-low)*scale+'%';
        item.append(value);
      }
      item.onclick=()=>choose(c.key);
    }
    plot.append(item);
  }
  return plot;
}

export function setupBoard({getState,openBooking,editBudget}){
  let keys=[],end=null,model,history=false,detail,range;
  const dialog=$('bb-dialog'),list=$('bb-list'),select=$('bb-month');
  function render(){
    const state=getState(),today=berlinToday();
    keys=budgetMonths(state.bookings,today);
    if(!keys.includes(end))end=keys[0];
    select.replaceChildren(...keys.map(key=>new Option(month(key),key)));
    select.value=end;
    $('bb-prev').disabled=end===keys.at(-1);
    $('bb-next').disabled=$('bb-now').disabled=end===keys[0];
    model=budgetBoard(state,end,Number($('bb-period').value),today);
    const t=model.totals,hasData=model.present.has(end);
    const summary=$('bb-consumption'),all=model.consumption;
    const info=el('span',hasData?'Konsum gesamt '+money(t.spent):'Keine Buchungen in diesem Monat');
    if(hasData&&all.average!==null){
      info.append(badge(all.current));
      if(model.throughDay)info.append(el('small',sameDay(all,model.throughDay)));
    }
    if(hasData)info.append(el('small','Davon ohne Limit '+money(t.spent-t.covered)));
    summary.replaceChildren(info,bars(all));
    $('bb-covered').textContent=t.planned&&hasData?money(t.covered):'–';
    $('bb-limit').textContent=t.planned?money(t.limit):'–';
    $('bb-limit-note').textContent=t.planned===1?'1 Kategorie':t.planned+' Kategorien';
    $('bb-rest').textContent=t.planned&&hasData?money(t.limit-t.covered):'–';
    $('bb-rest').classList.toggle('bb-deficit',t.limit<t.covered);
    draw();
  }
  function draw(){
    const q=$('bb-search').value.toLocaleLowerCase('de').trim(),filter=$('bb-filter').value;
    const shown=model.rows.filter(r=>r.name.toLocaleLowerCase('de').includes(q)&&
      (filter==='all'||filter==='over'&&r.current.remaining<0||filter==='planned'&&r.current.limit!=null||
      filter==='unplanned'&&r.kind==='expense'&&r.current.limit==null));
    $('bb-current').setAttribute('aria-pressed',String(!history));
    $('bb-history').setAttribute('aria-pressed',String(history));
    const count=shown.length===1?'1 Kategorie':shown.length+' Kategorien';
    const note=history?'Seitlich scrollen für weitere Monate':model.totals.over?model.totals.over+' über Budget':'';
    const basis=model.priorCount===0?'Keine Vormonatsdaten':model.priorCount===1?'Ø aus 1 Vormonat':'Ø aus '+model.priorCount+' Vormonaten';
    $('bb-status').textContent=[count,note,basis].filter(Boolean).join(' · ');
    $('bb-legend').replaceChildren(legend(model));
    list.replaceChildren();
    list.classList.toggle('bb-matrix',history);
    if(!shown.length)list.append(el('p','Keine passenden Kategorien.','bb-empty'));
    for(const [kind,title] of Object.entries(types)){
      const rows=shown.filter(r=>r.kind===kind);
      if(!rows.length)continue;
      const group=el('section',null,'bb-group');
      group.append(el('h3',title+' · '+rows.length));
      if(history)group.append(matrix(rows));
      else{
        const head=el('div',null,'bb-line bb-head');
        for(const label of ['Kategorie','Ist',kind==='expense'?'Budget':'','Rest','Verlauf','Ø Vormonate'])head.append(el('span',kind!=='expense'&&label==='Rest'?'':label));
        group.append(head);
        for(const r of rows)group.append(line(r));
      }
      list.append(group);
    }
    $('bb-explain').textContent='Ist nach zugeordneten Erstattungen. Offene Zahlungen zählen erst bei Buchung. Das Budget enthält verfügbare Überträge. Die gestrichelte Linie zeigt den Durchschnitt der sichtbaren Vormonate mit Buchungen. Der rechte Balken zeigt den gewählten Monat, im laufenden Monat den bisherigen Stand. Monate ohne Daten erscheinen als Strich. Anlagen und Umbuchungen werden getrennt mit Abgängen abzüglich Eingängen gezeigt.';
  }
  function line(r){
    const c=r.current,limited=c.limit!=null;
    const button=el('button',null,'bb-line bb-item '+over(c));
    button.dataset.category=r.name;
    const label=el('span',null,'plan-identity'),name=el('span',r.name);
    name.append(el('small','Ø '+money(r.average),'bb-mobile-avg'));
    label.append(icon(r,getState()),name);
    const actual=el('b',money(c.spent),'bb-actual');
    const budget=el('span',limited?money(c.limit):r.kind==='expense'?'Ohne Limit':'','bb-target');
    if(c.carry)budget.append(el('small','inkl. '+money(c.carry)+' Übertrag'));
    const rest=el('span',limited?status(c):'','bb-balance');
    if(limited&&c.spent!==null){
      const bar=el('progress');
      bar.max=c.limit;bar.value=Math.max(0,c.spent);
      bar.setAttribute('aria-label','Verbrauch '+r.name);
      rest.append(bar);
    }
    const avg=el('span',null,'bb-avg');
    avg.append(el('span',money(r.average)),badge(c));
    button.append(label,actual,budget,rest,bars(r),avg);
    button.onclick=()=>open(r,end);
    return button;
  }
  function matrix(rows){
    const wrap=el('div',null,'bb-scroll'),grid=el('table');
    const header=grid.createTHead().insertRow();
    for(const text of ['Kategorie',...model.months.map(k=>month(k,short)),'Ø Vormonate']){
      const th=el('th',text);th.scope='col';header.append(th);
    }
    const body=grid.createTBody();
    for(const r of rows){
      const tr=body.insertRow(),th=el('th');
      th.scope='row';
      const name=el('button',null,'plan-identity');
      const identity=el('span',r.name);
      identity.append(bars(r));
      name.append(icon(r,getState()),identity);
      name.onclick=()=>open(r,end);
      th.append(name);tr.append(th);
      for(const c of r.cells){
        const button=el('button',money(c.spent),over(c));
        button.setAttribute('aria-label',r.name+' · '+month(c.key)+' · '+money(c.spent)+' · '+difference(c)+(c.limit!=null?' · '+status(c):''));
        if(c.delta!==null)button.append(badge(c));
        button.onclick=()=>open(r,c.key);
        if(c.limit!=null&&c.spent!==null)button.append(el('small',c.remaining<0?money(-c.remaining)+' über Limit':status(c)));
        tr.insertCell().append(button);
      }
      tr.insertCell().textContent=money(r.average);
    }
    wrap.append(grid);
    return wrap;
  }
  function open(r,key){
    detail=r;
    range=model;
    $('bb-identity').querySelector('img')?.remove();
    $('bb-identity').prepend(icon(r,getState()));
    $('bb-title').textContent=r.name;
    const options=[...new Set([...keys,...model.months])].sort().reverse();
    $('bb-detail-month').replaceChildren(...options.map(k=>new Option(month(k),k)));
    $('bb-detail-month').value=key;
    drawDetail();
    dialog.showModal();
  }
  function drawDetail(){
    const key=$('bb-detail-month').value;
    if(!range.months.includes(key))range=model.months.includes(key)?model:budgetBoard(getState(),key,Number($('bb-period').value));
    detail=range.rows.find(r=>r.kind===detail.kind&&r.name===detail.name);
    const c=detail.cells.find(x=>x.key===key);
    const metrics=$('bb-metrics');
    metrics.replaceChildren();
    const pairs=[['Ist',money(c.spent)],[key===range.months[0]?'Ø Vormonate':'Ø im Diagramm',money(detail.average)]];
    if(c.limit!=null)pairs.splice(1,0,['Budget',money(c.limit)],['Rest',money(c.remaining)]);
    for(const [title,value] of pairs){
      const div=el('div',title);
      div.append(el('strong',value,title==='Rest'?over(c):''));
      metrics.append(div);
    }
    $('bb-edit').hidden=detail.kind!=='expense';
    $('bb-edit').textContent=Object.hasOwn(getState().budgets||{},detail.name)?'Monatslimit bearbeiten':'Monatslimit festlegen';
    const chart=$('bb-chart');
    const plot=bars(detail,key,k=>{
      $('bb-detail-month').value=k;
      drawDetail();
      chart.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    });
    chart.replaceChildren(badge(c));
    if(key===range.months[0]&&detail.sameDayAverage!==null)chart.append(el('p',sameDay(detail,range.throughDay),'bb-note'));
    chart.append(plot,legend(range));
    $('bb-detail-note').textContent=[types[detail.kind],range.priorCount?'Ø vor '+month(range.months[0])+' ('+range.priorCount+' Mon.)':'Keine Vormonatsdaten',c.carry?money(c.carry)+' Übertrag enthalten':''].filter(Boolean).join(' · ');
    const items=[...(detail.entries.get(key)||[])].sort((a,b)=>b.booking.date.localeCompare(a.booking.date));
    const box=$('bb-transactions');
    box.replaceChildren();
    $('bb-transactions-title').textContent='Buchungen ('+items.length+')';
    if(!items.length)box.append(el('p','Keine Buchungen in dieser Kategorie für '+month(key)+'.','note'));
    let index=0;
    function append(){
      const until=Math.min(index+60,items.length);
      for(;index<until;index++){
        const {booking:b,value}=items[index];
        const btn=el('button',null,'flex-transaction');
        const title=el('span');
        title.append(el('strong',b.payee||'Buchung'),el('small',b.date+(b.refund?' · Erstattung':b.splits?.length?' · Teilbetrag':'')));
        btn.append(bookingIcon({...b,category:detail.name,splits:null},getState()),title,el('b',money(b.amount<0?-value:Math.abs(value)),b.amount>0?'positive':''));
        btn.onclick=()=>{dialog.close();openBooking(b);};
        box.append(btn);
      }
      if(index<items.length){
        const more=el('button','Weitere Buchungen','btn');
        more.onclick=()=>{more.remove();append();};
        box.append(more);
      }
    }
    append();
    dialog.querySelector('.bb-content').scrollTop=0;
  }
  $('bb-edit').onclick=()=>{dialog.close();editBudget(detail.name);};
  $('bb-close').onclick=()=>dialog.close();
  $('bb-detail-month').onchange=drawDetail;
  $('bb-current').onclick=()=>{history=false;draw();};
  $('bb-history').onclick=()=>{history=true;draw();};
  $('bb-search').oninput=draw;
  $('bb-filter').onchange=draw;
  $('bb-period').onchange=render;
  select.onchange=()=>{end=select.value;render();};
  $('bb-prev').onclick=()=>{end=keys[keys.indexOf(end)+1];render();};
  $('bb-next').onclick=()=>{end=keys[keys.indexOf(end)-1];render();};
  $('bb-now').onclick=()=>{end=keys[0];render();};
  function showDetail(category){
    const row=model.rows.find(r=>r.kind==='expense'&&r.name===category);
    if(row)open(row,end);
  }
  return {render,detail:showDetail,select:key=>{end=key;history=false;$('bb-search').value='';$('bb-filter').value='all';}};
}
