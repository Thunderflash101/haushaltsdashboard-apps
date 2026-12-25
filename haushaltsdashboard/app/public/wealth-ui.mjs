import {emptyWealth,kinds,net,parseEuros,validateWealth,wealthReport} from './wealth.mjs';
import {merchantKey,iconImage} from './booking-icons.mjs';

const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const euro=c=>fmt.format(c/100);
const signed=c=>(c>0?'+':'')+euro(c);
const inputValue=c=>c==null?'':(c/100).toFixed(2).replace('.',',');
const date=iso=>iso.split('-').reverse().join('.');
const icons={cash:'euro-banknote',depot:'potted-plant',property:'house',other:'bar-chart',loan:'credit-card'};
const examples={cash:'z. B. Tagesgeld',depot:'z. B. Consorsbank ETF-Depot',property:'z. B. Eigenheim',other:'z. B. Auto',loan:'z. B. Immobilienkredit'};

function el(tag,text,style){
  const n=document.createElement(tag);
  if(text!=null)n.textContent=text;
  if(style)n.className=style;
  return n;
}
function allocation({groups,point}){
  const bar=$('wealth-bar'),legend=$('wealth-legend');
  bar.replaceChildren();legend.replaceChildren();
  if(!point.assetsCents){
    legend.append(el('span','Erfasse Guthaben, Depotwerte oder eine Immobilie, um die Aufteilung zu sehen.'));
    return;
  }
  for(const [kind,value] of Object.entries(groups)){
    if(!value)continue;
    const percent=value/point.assetsCents*100;
    const segment=el('span',null,'wealth-'+kind);
    segment.style.width=percent+'%';
    bar.append(segment);
    const item=el('div');
    item.append(el('i',null,'wealth-'+kind),el('span',kind==='cash'?'Guthaben':kinds[kind]),
      el('small',percent.toLocaleString('de-DE',{maximumFractionDigits:1})+' %'),el('b',euro(value)));
    legend.append(item);
  }
}
function chart({history,trend:points,hasValues,scopeChanged}){
  const box=$('wealth-chart');
  box.replaceChildren();
  if(scopeChanged&&points.length<2){
    box.append(el('strong','Neue Vergleichsbasis'),el('p','Sichere einen Stand mit der aktuellen Kontoauswahl. Frühere Stände bleiben in der Liste erhalten.'));
    return;
  }
  if(points.length<2){
    box.append(el('strong',history.length?'Erster Stand gesichert':'Dein Vermögensverlauf'),
      el('p',history.length?'Ab dem nächsten Tag siehst du die Veränderung zum gesicherten Stand.':'Sichere deinen ersten Stand, um dein Nettovermögen über die Zeit zu vergleichen.'));
    return;
  }
  const first=points[0],last=points.at(-1),values=points.map(net);
  const low=Math.min(...values),high=Math.max(...values);
  const start=Date.parse(first.date),duration=Date.parse(last.date)-start;
  const coords=points.map(p=>[8+304*(Date.parse(p.date)-start)/duration,high===low?56:100-88*(net(p)-low)/(high-low)]);
  const svg=(tag,attrs)=>{
    const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);
    return node;
  };
  const graph=svg('svg',{viewBox:'0 0 320 112',role:'img','aria-label':'Nettovermögen von '+euro(net(first))+' bis '+euro(net(last))+'. Tief '+euro(low)+', Hoch '+euro(high)});
  for(const y of [12,56,100])graph.append(svg('path',{d:'M8 '+y+'h304',stroke:'var(--border)','stroke-dasharray':'3 4'}));
  graph.append(svg('polyline',{points:coords.join(' '),fill:'none',stroke:'currentColor','stroke-width':3,'stroke-linejoin':'round'}));
  for(const [x,y] of coords)graph.append(svg('circle',{cx:x,cy:y,r:4,fill:'var(--surface)',stroke:'currentColor','stroke-width':2}));
  const labels=el('div',null,'wealth-axis');
  for(const p of [first,last]){
    const label=el('div',hasValues&&p===last?'Heute':date(p.date));
    label.append(el('b',euro(net(p))));
    labels.append(label);
  }
  box.append(graph,labels);
}

export function setupWealth({getState,save,view}){
  const dialog=$('wealth-dialog'),kind=$('wealth-kind');
  let report,editing=null,shown=20,priorData;
  const data=()=>getState().wealth??emptyWealth();
  function commit(changes){
    const next={...data(),...changes},error=validateWealth(next);
    if(error){
      $(dialog.open?'wealth-error':'wealth-message').textContent=error;
      return false;
    }
    getState().wealth=next;
    save();
    render(report);
    return true;
  }
  function kindFields(){
    const loan=kind.value==='loan',depot=kind.value==='depot';
    $('wealth-name').placeholder=examples[kind.value];
    $('wealth-value-label').textContent=loan?'Offene Restschuld in €':depot?'Aktueller Depotwert in €':'Aktueller Wert in €';
    $('wealth-basis-field').hidden=!loan&&!depot;
    $('wealth-basis-label').textContent=loan?'Ursprünglicher Kredit in € (optional)':'Einstandswert in € (optional)';
    $('wealth-hint').textContent=loan?'Gib die Restschuld als positiven Betrag ein. Sie wird automatisch abgezogen.':
      depot?'Nutze den aktuellen Marktwert. Erfasse entweder das gesamte Depot oder die einzelnen ETFs.':
      'Erfasse nur zusätzliche Werte. Das Haushaltskonto kannst du direkt aus der Planung übernehmen.';
  }
  function edit(p){
    editing=p;
    $('wealth-title').textContent=p?'Position bearbeiten':'Position hinzufügen';
    kind.value=p?.kind||'depot';
    kindFields();
    $('wealth-name').value=p?.name||'';
    $('wealth-value').value=inputValue(p?.valueCents);
    $('wealth-basis').value=inputValue(p?.basisCents);
    $('wealth-date').oninput=()=>{$('wealth-date').dataset.manual='1';};
    delete $('wealth-date').dataset.manual;
    $('wealth-value').oninput=()=>{
      if(!$('wealth-date').dataset.manual)$('wealth-date').value=report.today;
    };
    $('wealth-date').max=report.today;
    $('wealth-date').value=p?.date||report.today;
    $('wealth-remove').hidden=!p;
    $('wealth-error').textContent='';
    dialog.showModal();
  }
  for(const [id,title] of Object.entries(kinds))kind.add(new Option(title,id));
  kind.onchange=()=>{$('wealth-basis').value='';kindFields();};
  $('wealth-today').onclick=()=>$('wealth-date').value=report.today;
  $('wealth-open').onclick=()=>view('wealth');
  $('wealth-add').onclick=()=>edit(null);
  $('wealth-close').onclick=$('wealth-cancel').onclick=()=>dialog.close();
  $('wealth-form').onsubmit=event=>{
    event.preventDefault();
    const p={id:editing?.id||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),kind:kind.value,name:$('wealth-name').value.trim(),
      date:$('wealth-date').value,valueCents:parseEuros($('wealth-value').value)};
    if(!$('wealth-basis-field').hidden&&$('wealth-basis').value.trim())p.basisCents=parseEuros($('wealth-basis').value);
    const positions=editing?data().positions.map(x=>x.id===editing.id?p:x):[...data().positions,p];
    if(commit({positions}))dialog.close();
  };
  $('wealth-remove').onclick=()=>{
    if(confirm('„'+editing.name+'“ entfernen? Gesicherte Stände bleiben erhalten.')&&
      commit({positions:data().positions.filter(p=>p.id!==editing.id)}))dialog.close();
  };
  $('wealth-include').onchange=e=>commit({includeAccount:e.target.checked});
  $('wealth-record').onclick=()=>{
    const {point,hasValues}=wealthReport(data(),report);
    if(!hasValues)return;
    const history=data().history.filter(p=>p.date!==point.date);
    if(history.length<data().history.length&&!confirm('Den gesicherten Stand von heute ersetzen?'))return;
    if(commit({history:[...history,point]}))$('wealth-message').textContent='Stand vom '+date(point.date)+' erfasst.';
  };

  function row(icon,name,value,info,onClick){
    const button=el('button',null,'wealth-row');
    const desc=el('span',name),amount=el('b',euro(value));
    if(value<0)amount.className='wealth-negative';
    desc.append(el('small',info));
    button.append(iconImage(icon),desc,amount,el('span','›','wealth-arrow'));
    button.onclick=onClick;
    $('wealth-list').append(button);
    return {button,desc,amount};
  }
  function positions(w){
    $('wealth-list').replaceChildren();
    const {balance,settings}=report;
    if(data().includeAccount){
      const source=settings.balanceSource==='manual'?'Manuelle Basis':'Bankstand';
      const {amount}=row('bank','Haushaltskonto',w.account,balance?source+' vom '+date(balance.date)+' · mit Buchungen bis heute':'In der Planung einrichten',()=>{
        view('forecast');
        $('forecast-settings').open=true;
        $('forecast-settings').scrollIntoView({block:'center'});
      });
      if(!w.point.accountIncluded)amount.textContent='Einrichten';
    }
    const items=[...data().positions].sort((a,b)=>Number(a.kind==='loan')-Number(b.kind==='loan')||b.valueCents-a.valueCents);
    for(const p of items){
      const loan=p.kind==='loan',future=p.date>report.today;
      const icon=merchantKey({payee:p.name,purpose:'',category:''})||icons[p.kind];
      const {desc,button}=row(icon,p.name,loan?-p.valueCents:p.valueCents,kinds[p.kind]+' · '+date(p.date),()=>edit(p));
      button.setAttribute('aria-haspopup','dialog');
      if(future||p.date<w.staleBefore)desc.append(el('small',future?'Noch nicht eingerechnet':'Stand prüfen','wealth-stale'));
      if(p.basisCents&&loan){
        const paid=p.basisCents-p.valueCents;
        const percent=Math.floor(paid*100/p.basisCents);
        desc.append(el('small',percent+' % getilgt · '+euro(paid)));
        const bar=el('progress');
        bar.max=p.basisCents;bar.value=paid;
        bar.setAttribute('aria-label','Tilgung '+p.name);
        button.append(bar);
      }else if(p.basisCents){
        const diff=p.valueCents-p.basisCents;
        desc.append(el('small',signed(diff)+' zum Einstand',diff<0?'wealth-negative':'wealth-positive'));
      }
    }
    if(!items.length)$('wealth-list').append(el('p','Füge dein erstes Depot, ein weiteres Konto oder einen Kredit hinzu.','wealth-empty'));
  }
  function historyRows(w){
    const list=$('wealth-history');
    list.replaceChildren();
    $('wealth-details').hidden=!w.history.length;
    $('wealth-count').textContent='Gesicherte Stände ('+w.history.length+')';
    $('wealth-record').disabled=!w.hasValues;
    $('wealth-record').textContent=w.history.at(-1)?.date===report.today?'Stand ersetzen':'Stand sichern';
    $('wealth-history-note').textContent='Die Grafik zeigt bis zu zwölf Stände mit gleicher Kontoauswahl. Auch Einzahlungen und neue Positionen verändern die Summe.';
    for(const h of w.history.slice(-shown).reverse()){
      const entry=el('div',null,'wealth-entry'),name=el('span',date(h.date));
      name.append(el('small',h.accountIncluded?'Mit Haushaltskonto':'Ohne Haushaltskonto'));
      const remove=el('button','×','btn small');
      remove.setAttribute('aria-label','Stand vom '+date(h.date)+' löschen');
      remove.onclick=()=>{
        if(confirm('Den Stand vom '+date(h.date)+' löschen?'))commit({history:data().history.filter(x=>x.date!==h.date)});
      };
      entry.append(name,el('b',euro(net(h))),remove);
      list.append(entry);
    }
    if(w.history.length>shown){
      const more=el('button','Ältere Stände anzeigen','btn small');
      more.onclick=()=>{shown+=20;historyRows(w);};
      list.append(more);
    }
  }
  function render(next){
    const same=priorData===getState().wealth&&report?.today===next.today&&report.current===next.current&&
      report.balance?.date===next.balance?.date&&report.settings.balanceSource===next.settings.balanceSource;
    priorData=getState().wealth;
    report=next;
    if(same)return;
    const w=wealthReport(data(),report);
    const value=w.hasValues?euro(net(w.point)):'–';
    $('wealth-preview').textContent=w.hasValues?value:'Einrichten';
    $('wealth-net').textContent=value;
    $('wealth-assets').textContent=w.hasValues?euro(w.point.assetsCents):'–';
    $('wealth-debt').textContent=w.hasValues?euro(w.point.debtCents):'–';
    $('wealth-change').textContent=w.difference!=null?signed(w.difference)+' seit '+date(w.previous.date):
      !w.hasValues?'Noch keine Werte erfasst':w.previous?'Kontoumfang geändert · Vergleich entfällt':'Vermögenswerte abzüglich Schulden';
    $('wealth-warnings').hidden=!w.warnings.length;
    $('wealth-warnings').textContent=w.warnings.join(' ');
    $('wealth-include').checked=data().includeAccount;
    $('wealth-message').textContent='';
    allocation(w);
    positions(w);
    chart(w);
    historyRows(w);
  }
  return render;
}
