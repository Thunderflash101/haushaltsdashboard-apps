import {priceWatch,compareOffer,rhythms,spendingSignals} from './prices.mjs';
import {bookingIcon} from './booking-icons.mjs';
import {cents} from './finance.mjs';
import {contractTerm} from './contracts.mjs';

const $=id=>document.getElementById(id);
const currency=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const money=n=>currency.format(n/100);
const signed=n=>(n>0?'+':'')+money(n);
const date=iso=>iso.split('-').reverse().join('.');
const percent=n=>new Intl.NumberFormat('de-DE',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'}).format(n);
const status={up:'Mehrfach höher',down:'Mehrfach niedriger',steady:'Stabil',review:'Prüfen'};
function el(tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  return node;
}
function action(text,fn){
  const button=el('button',text,'btn small');
  button.type='button';button.onclick=fn;
  return button;
}
const note=text=>el('p',text,'price-note');
function numberField(label,value){
  const wrap=el('label',label),input=el('input');
  input.type='text';input.inputMode='decimal';input.maxLength=13;input.placeholder='0,00';
  input.value=value;wrap.append(input);
  return wrap;
}
function parsePrice(value){
  const decimal=value.trim();
  return /^\d{1,10}([,.]\d{1,2})?$/.test(decimal)?cents(decimal.replace(',','.')):NaN;
}
function calculator(item){
  const section=el('div',null,'price-comparison');
  const target=numberField('Neuer Betrag in € · '+rhythms[item.cycle],item.kind==='up'?(item.previous/100).toFixed(2).replace('.',','):'');
  const fee=numberField('Einmalige Kosten in €','0');
  const output=el('div',null,'price-output');output.setAttribute('aria-live','polite');
  section.append(el('h4','Angebot vergleichen'),target,fee,output,note('Rechenbeispiel ab sofort bei gleichem Rhythmus. Kündigungsfristen und Überschneidungen bitte separat prüfen. Es wird nichts gespeichert.'));
  function calculate(){
    const price=target.lastChild,charge=fee.lastChild;
    const comparison=compareOffer(item.current,item.cycle,parsePrice(price.value),parsePrice(charge.value||'0'));
    output.replaceChildren();
    if(!comparison){
      output.textContent=price.value===''?'Trage einen Vergleichspreis ein.':'Bitte Beträge ab 0 € mit höchstens zwei Nachkommastellen eintragen.';
      return;
    }
    for(const [label,value] of [['Im ersten Jahr',comparison.first],['Pro Folgejahr',comparison.annual],['Ø pro Monat danach',comparison.monthly]]){
      const metric=el('div');
      metric.append(el('span',label),el('strong',money(Math.abs(value))+(value<0?' mehr':value>0?' gespart':' Unterschied'),value<0?'price-up':'price-down'));
      output.append(metric);
    }
  }
  section.oninput=calculate;calculate();
  return section;
}
function detail(item,actions,today){
  const body=el('div',null,'price-detail');
  if(item.source==='plan')body.append(note('Vergleich mit deinem gespeicherten Planbetrag. Eine Änderung des Tarifs lässt sich daraus allein nicht ableiten.'));
  else if(item.source==='single')body.append(note('Es liegt erst ein früherer Vergleichswert vor. Prüfe den Bescheid oder die Rechnung.'));
  else if(item.kind==='review')body.append(note('Erst einmal abweichend gebucht. Eine Nachzahlung oder Gutschrift kann den Betrag beeinflussen.'));
  else if(item.annual)body.append(note('Seit '+date(item.changed)+' wurde der neue Betrag '+item.runs+' Mal abgebucht. Bei unverändertem Rhythmus sind das '+money(Math.abs(item.annual))+(item.annual>0?' mehr':' weniger')+' pro Jahr.'));
  if(item.contract){
    const term=contractTerm(item.contract,today);
    if(term.deadline)body.append(note('Hinterlegte Kündigungsfrist · '+date(term.deadline)));
  }
  const history=el('div',null,'price-history');
  history.append(el('h4','Letzte Abbuchungen'));
  for(const entry of item.history.slice(0,6)){
    const row=el('button',null,'price-payment');
    row.append(el('span',entry.b.date),el('b',money(entry.amount)+' ›'));
    row.onclick=()=>actions.booking(entry.b);
    history.append(row);
  }
  body.append(history);
  if(item.contract)body.append(action('Vertrag prüfen',()=>actions.contract(item.contract)));
  else if(item.plan)body.append(action('Fixkosten bearbeiten',()=>actions.fixed(item.plan.index)));
  else body.append(action('Serie prüfen',()=>actions.series(item.history[0].b.payee)));
  body.append(calculator(item));
  return body;
}

export function setupPrices({getState,getAccount,booking,contract,fixed,series,calendar}){
  const dialog=$('prices-dialog'),list=$('price-list'),filter=$('price-filter'),search=$('price-search');
  let result,signals,state,today,budget;
  const leave=fn=>value=>{dialog.close();fn(value)};
  const actions={booking,contract:leave(contract),fixed:leave(fixed),series:leave(series)};
  function card(item){
    const panel=el('details',null,'price-card'),summary=el('summary');
    const label=el('div'),line=el('span',null,'price-sub');
    const icon=bookingIcon(item.history[0].b,state);
    const caption=item.previous?money(item.previous)+' → '+money(item.current):money(item.current);
    label.append(el('strong',item.name),el('small',item.category+' · '+rhythms[item.cycle]));
    line.textContent=(item.source==='plan'?'Plan ':'')+caption;
    label.append(line);
    const amount=el('div',null,'price-delta');
    amount.append(el('span',status[item.kind],'price-tag price-'+item.kind));
    if(item.previous){
      amount.append(el('b',signed(item.delta)),el('small',percent(item.delta/item.previous)));
    }
    summary.append(icon,label,amount,el('span','›','price-arrow'));
    panel.append(summary);
    panel.ontoggle=()=>{
      if(panel.open&&panel.children.length===1)panel.append(detail(item,actions,today));
    };
    return panel;
  }
  function draw(){
    const q=search.value.toLocaleLowerCase('de').trim(),mode=filter.value;
    const matches=(...parts)=>!q||parts.join(' ').toLocaleLowerCase('de').includes(q);
    list.replaceChildren();
    if(mode==='all'||mode==='review'){
      for(const row of result.missing){
        if(!matches(row.name,row.category))continue;
        const box=el('article',null,'price-card price-alert');
        box.append(el('strong',row.name+' · '+currency.format(-row.amount)),note('Seit '+date(row.originalDate)+' keine passende Abbuchung gefunden. Bitte den Bankabruf und die Zuordnung prüfen.'),
          action('Im Kalender ansehen',leave(()=>calendar(row.originalDate))));
        list.append(box);
      }
    }
    if(mode==='all'||mode==='flex'){
      for(const row of signals){
        if(!matches(row.category))continue;
        const box=el('article',null,'price-card price-alert');
        box.append(el('strong',row.category+' · '+money(row.extra)+' über dem Vergleichswert'),
          note('Diesen Monat bereits '+money(row.spent)+' ausgegeben. Der mittlere Wert der letzten drei vollen Monate liegt bei '+money(row.baseline)+'.'),
          action('Ausgaben ansehen',leave(()=>budget(row.category))));
        list.append(box);
      }
    }
    const items=result.items.filter(r=>(mode==='all'||mode===r.kind)&&matches(r.name,r.category,r.history[0].b.payee));
    const count=list.children.length+items.length;
    $('price-count').textContent=q||mode!=='all'?count+' Treffer':result.items.length+' Zahlungsreihen · '+result.changes.length+' Abweichungen';
    let offset=0;
    const more=action('Weitere anzeigen',append);
    function append(){
      more.remove();
      for(const row of items.slice(offset,offset+20))list.append(card(row));
      offset+=20;
      if(offset<items.length)list.append(more);
    }
    append();
    if(!list.children.length)list.append(note(mode==='all'&&!q?'Noch keine vergleichbaren Zahlungen. Pflege deine Verträge oder markiere regelmäßige Abbuchungen als Fixkosten.':'Keine Treffer in dieser Auswahl.'));
  }
  function open(mode='all'){
    search.value='';filter.value=mode;
    draw();dialog.showModal();$('prices-scroll').scrollTop=0;
  }
  $('price-open').onclick=$('price-contracts').onclick=()=>open();
  $('prices-close').onclick=()=>dialog.close();
  filter.onchange=search.oninput=draw;
  dialog.onclose=()=>{if(!dialog.open)list.replaceChildren()};
  function update(report,bankNotice,openBudget){
    state=getState();today=report.today;budget=openBudget;
    result=priceWatch(state,report,getAccount(),bankNotice?.failed);
    signals=spendingSignals(report);
    const count=result.changes.length+result.missing.length+signals.length;
    $('price-open').textContent='Preischeck'+(count?' ('+count+')':'');
    $('price-potential').textContent=money(result.annual);
    $('price-monthly').textContent='Ø '+money(Math.round(result.annual/12))+' pro Monat';
    $('price-reduced').textContent=money(result.reduced);
    if(dialog.open)draw();
    return {...result,signals,open};
  }
  return update;
}
