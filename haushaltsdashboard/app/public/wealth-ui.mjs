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

export function setupWealth({getState,save,view,getPortfolio=()=>({}),owner=false,canBank=owner}){
  const dialog=$('wealth-dialog'),kind=$('wealth-kind');
  let report,editing=null,shown=20,priorPortfolio,priorData;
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
  $('wealth-manage').hidden=!canBank;
  $('wealth-prices').hidden=!owner;
  const quotes=()=>getPortfolio().quotes||[];
  const symbol=$('wealth-symbol'),units=$('wealth-units');
  const quantity=()=>/^\d+(?:[.,]\d{1,6})?$/.test(units.value.trim())?Number(units.value.trim().replace(',','.')):NaN;
  function showQuote(){
    const auto=kind.value==='depot'&&symbol.value;
    $('wealth-units-field').hidden=!auto;
    units.required=!!auto;
    const q=quotes().find(x=>x.symbol===symbol.value);
    const total=q&&quantity()*q.price;
    $('wealth-price').textContent=!auto?'':!q?'Kurs deaktiviert. Der Ersatzwert gilt.':
      q.price.toLocaleString('de-DE',{maximumFractionDigits:6})+' € pro Stück · '+date(q.date)+(total>0?' · '+euro(Math.round(total*100)):'');
    if(auto){
      $('wealth-value-label').textContent='Ersatzwert in €';
      $('wealth-hint').textContent='Der Ersatzwert gilt bei fehlendem oder veraltetem Kurs. Aktualisiere die Stückzahl selbst nach Käufen und Verkäufen.';
    }
    $('wealth-value').required=!auto||!q;
    $('wealth-value').placeholder=auto&&q?'Leer lassen für aktuellen Kurswert':'0,00';
  }
  units.oninput=showQuote;
  symbol.onchange=()=>{kindFields();showQuote();};
  const ledger=$('ledger');
  $('ledger-close').onclick=()=>ledger.close();
  let opening=0;
  async function openLedger(a){
    const token=++opening,box=$('ledger-rows'),period=$('ledger-month'),summary=$('ledger-summary');
    $('ledger-title').textContent=a.name+' · '+a.mask;
    const cash=a.balance?.type==='OTHR';
    $('ledger-balance').textContent=a.balance?(cash?'Cash · ':'')+euro(Math.round(a.balance.amount*100))+' · Stand '+date(a.balance.date):'Kein gebuchter Saldo';
    if(cash)$('ledger-balance').append(el('small','Verrechnungskonto · Sonstiger Saldo (OTHR)'));
    if(a.indications?.length){
      for(const b of a.indications){
        $('ledger-balance').append(el('small',b.label+' · '+euro(Math.round(b.amount*100))+' · '+
          (b.inferredDate?'Abruf ':'Stand ')+date(b.date)+' ('+b.type+')'));
      }
      $('ledger-balance').append(el('small','Diese zusätzlichen Bankwerte sind im Vermögen nicht eingerechnet.'));
    }
    if(a.balance?.fetchedAt)$('ledger-balance').append(el('small','Saldo abgerufen am '+new Date(a.balance.fetchedAt).toLocaleString('de-DE',{dateStyle:'short',timeStyle:'short'})));
    if(a.failed)$('ledger-balance').append(el('small','Umsatzliste konnte nicht aktualisiert werden.'));
    box.textContent='Umsätze werden geladen …';summary.replaceChildren();
    period.replaceChildren(new Option('Alle Monate',''));period.disabled=true;
    ledger.showModal();
    try{
      const response=await fetch('api/ledger?id='+encodeURIComponent(a.id),{cache:'no-store'});
      if(!response.ok)throw Error();
      const rows=await response.json();
      if(token!==opening)return;
      for(const month of new Set(rows.map(r=>r.date.slice(0,7)))){
        const title=new Date(month+'-01T12:00:00Z').toLocaleDateString('de-DE',{month:'long',year:'numeric'});
        period.add(new Option(title,month));
      }
      period.disabled=!rows.length;
      period.onchange=()=>{
        const visible=rows.filter(r=>r.date.startsWith(period.value));
        const sum=kind=>visible.reduce((n,r)=>n+(r.kind===kind?Math.round(r.amount*100):0),0);
        summary.replaceChildren();
        for(const kind of ['Zinsen','Dividende']){
          const value=sum(kind);
          if(value){const item=el('span',kind==='Dividende'?'Dividenden':kind);item.append(el('b',euro(value)));summary.append(item);}
        }
        let count=0;
        box.textContent=visible.length?'':'Noch keine gebuchten Umsätze verfügbar.';
        function more(){
          for(const r of visible.slice(count,count+30)){
            const line=el('div',null,'wealth-entry');
            const title=el('span',r.payee||r.purpose||r.kind);
            title.append(el('small',[date(r.date),r.kind!=='Umsatz'&&r.kind,r.payee&&r.purpose].filter(Boolean).join(' · ')));
            line.append(title,el('b',signed(Math.round(r.amount*100)),r.amount>0?'wealth-positive':''));
            box.append(line);
          }
          count+=30;
          if(count<visible.length){
            const button=el('button','Weitere Umsätze','btn small');
            button.onclick=()=>{button.remove();more();};box.append(button);
          }
        }
        more();
      };
      period.onchange();
    }catch{if(token===opening)box.textContent='Umsätze konnten nicht geladen werden. Bitte erneut öffnen.';}
  }
  function kindFields(){
    const loan=kind.value==='loan',depot=kind.value==='depot';
    $('wealth-depot').hidden=!depot;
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
    $('wealth-broker').value=p?.broker||'';
    symbol.replaceChildren(new Option('Wert von Hand eintragen',''));
    for(const q of quotes())symbol.add(new Option(q.symbol+' · Yahoo Finance',q.symbol));
    if(p?.symbol&&!quotes().some(q=>q.symbol===p.symbol))symbol.add(new Option(p.symbol+' · inaktiv',p.symbol));
    symbol.value=p?.symbol||'';
    units.value=p?.units?String(p.units).replace('.',','):'';
    kindFields();showQuote();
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
  kind.onchange=()=>{$('wealth-basis').value='';kindFields();showQuote();};
  $('wealth-today').onclick=()=>$('wealth-date').value=report.today;
  $('wealth-open').onclick=()=>view('wealth');
  $('wealth-add').onclick=()=>edit(null);
  $('wealth-close').onclick=$('wealth-cancel').onclick=()=>dialog.close();
  $('wealth-form').onsubmit=event=>{
    event.preventDefault();
    const p={id:editing?.id||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),kind:kind.value,name:$('wealth-name').value.trim(),
      date:$('wealth-date').value,valueCents:parseEuros($('wealth-value').value)};
    if(p.kind==='depot'){
      if($('wealth-broker').value)p.broker=$('wealth-broker').value;
      if(symbol.value){
        p.symbol=symbol.value;p.units=quantity();
        const q=quotes().find(x=>x.symbol===p.symbol);
        if(q&&!$('wealth-value').value.trim()){p.valueCents=Math.round(q.price*p.units*100);p.date=q.date;}
      }
    }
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
    const {point,hasValues}=wealthReport(data(),report,getPortfolio());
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
    const {accounts=[],autoSync,intervalHours}=getPortfolio();
    const status=$('wealth-bank-status');
    status.hidden=!accounts.length&&!canBank;
    status.textContent=!accounts.length?'Über „Bankkonten verwalten“ kannst du weitere Konten automatisch abrufen.':
      autoSync?'Bankabruf alle '+intervalHours+' Stunden':'Automatischer Bankabruf aus';
    for(const a of accounts){
      const icon=merchantKey({payee:a.name})||'bank';
      const cash=a.balance?.type==='OTHR';
      const info=[a.mask,cash&&'Cash',a.balance&&date(a.balance.date),a.count+' Umsätze'].filter(Boolean).join(' · ');
      const {amount,desc,button}=row(icon,a.name,Math.round((a.balance?.amount||0)*100),info,()=>openLedger(a));
      button.setAttribute('aria-haspopup','dialog');
      if(!a.balance)amount.textContent='–';
      const other=a.indications?.[0];
      if(other){
        const value=euro(Math.round(other.amount*100));
        if(!a.balance){
          amount.textContent=value;
          amount.append(el('small','Nicht eingerechnet'));
        }
        desc.append(el('small',other.label+(a.balance?' · '+value:'')+' · '+(other.inferredDate?'Abruf ':'')+date(other.date)));
      }
      if(!a.included)desc.append(el('small','Vom Vermögen ausgeschlossen'));
      if(a.expired)desc.append(el('small','Freigabe abgelaufen','wealth-stale'));
      else{
        if(a.oldBalance&&(!other||a.balance))desc.append(el('small',cash?'Cash nicht aktualisiert':'Buchsaldo nicht aktualisiert','wealth-stale'));
        if(a.failed)desc.append(el('small','Umsätze nicht aktualisiert','wealth-stale'));
      }
    }
    const items=[...w.holdings].sort((a,b)=>Number(a.kind==='loan')-Number(b.kind==='loan')||b.valueCents-a.valueCents);
    for(const p of items){
      const loan=p.kind==='loan',future=p.date>report.today;
      const icon=merchantKey({payee:p.broker||p.name,purpose:'',category:''})||icons[p.kind];
      const {desc,button}=row(icon,p.name,loan?-p.valueCents:p.valueCents,(p.broker||kinds[p.kind])+' · '+date(p.date),()=>edit(data().positions.find(x=>x.id===p.id)));
      button.setAttribute('aria-haspopup','dialog');
      if(p.symbol){
        desc.append(el('small',p.units.toLocaleString('de-DE',{maximumFractionDigits:6})+' × '+p.symbol+(p.fallback?' · Ersatzwert':'')));
        if(p.monthly!=null)desc.append(el('small','Kurs im Monat '+p.monthly.toLocaleString('de-DE',{signDisplay:'exceptZero',maximumFractionDigits:2})+' %',p.monthly<0?'wealth-negative':'wealth-positive'));
      }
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
    if(!items.length&&!accounts.length)$('wealth-list').append(el('p','Füge dein erstes Depot, ein weiteres Konto oder einen Kredit hinzu.','wealth-empty'));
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
      name.append(el('small',(h.accountIncluded?'Mit Haushaltskonto':'Ohne Haushaltskonto')+(h.linked?' · '+h.linked.split(',').length+' weitere':'')));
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
    const same=priorPortfolio===getPortfolio()&&priorData===getState().wealth&&report?.today===next.today&&report.current===next.current&&
      report.balance?.date===next.balance?.date&&report.settings.balanceSource===next.settings.balanceSource;
    priorPortfolio=getPortfolio();priorData=getState().wealth;
    report=next;
    if(same)return;
    const w=wealthReport(data(),report,getPortfolio());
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
