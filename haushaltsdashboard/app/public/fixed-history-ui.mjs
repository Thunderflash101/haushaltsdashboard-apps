import {fixedHistory,possiblePairs,selectHistory} from './fixed-history.mjs';
import {bookingIcon} from './booking-icons.mjs';
import {targetKey} from './assignments.mjs';

const $=id=>document.getElementById(id);
function el(tag,text,cls){
  const element=document.createElement(tag);
  if(text!==undefined)element.textContent=text;
  if(cls)element.className=cls;
  return element;
}
function button(text,action){
  const b=el('button',text,'btn small');
  b.type='button';
  b.onclick=action;
  return b;
}

export function setupFixedHistory({getState,account,eur,monthLabel,openBooking,editContract}){
  const dialog=$('fixed-history'),plan=$('history-plan'),month=$('history-month'),search=$('history-search');
  const list=$('history-payments'),more=$('history-more'),info=$('history-related');
  const compare=$('history-compare');
  let history,items,cursor;

  function historyButton(f,index){
    const key=targetKey(f)||'fixed:'+index;
    const b=button('Buchungen',()=>open(key));
    b.setAttribute('aria-label','Buchungen · '+f.name+' · '+(f.contractId?'Vertrag':'Fixkosten'));
    b.setAttribute('aria-haspopup','dialog');
    return b;
  }

  function showPairs(){
    if(dialog.open)dialog.close();
    const area=$('fixed-overlap');
    area.replaceChildren();
    for(const [i,pair] of possiblePairs(getState()).entries()){
      const hint=el('div',undefined,'history-hint');
      const text=el('div');
      text.append(el('strong','Mögliche Doppelplanung'),el('span','Fixkosten „'+pair.name+'“ und Vertrag „'+pair.contractName+'“ sind getrennt angelegt.'));
      hint.append(text,button('Buchungen vergleichen',()=>open('compare:'+i)));
      area.append(hint);
    }
  }

  function open(key=''){
    history=fixedHistory(getState(),{account});
    plan.replaceChildren(new Option('Alle Fixkosten',''),new Option('Ohne Zuordnung','filter:unassigned'));
    history.pairs.forEach((pair,index)=>{
      plan.add(new Option('Vergleich · '+pair.name+(pair.contractName===pair.name?'':' / '+pair.contractName),'compare:'+index));
    });
    for(const p of [...history.plans.values()].sort((a,b)=>a.name.localeCompare(b.name,'de'))){
      plan.add(new Option(p.name+' · '+p.type,p.key));
    }
    plan.value=key;
    month.replaceChildren(new Option('Alle Monate',''),...[...new Set(history.rows.map(r=>r.month))].map(k=>new Option(monthLabel(k),k)));
    search.value='';
    changePlan();
    dialog.showModal();
  }

  function changePlan(){
    const current=history.plans.get(plan.value);
    compare.replaceChildren();
    if(current){
      const fixed=current.type==='Fixkosten';
      compare.add(new Option(fixed?'Mit Vertrag vergleichen …':'Mit Fixkostenposten vergleichen …',''));
      for(const p of history.plans.values()){
        if(p.type!==current.type)compare.add(new Option(p.name+' · '+p.category,p.key));
      }
    }
    compare.hidden=compare.options.length<2;
    refresh();
  }

  function refresh(){
    const key=plan.value;
    let pair=key.startsWith('compare:')?history.pairs[Number(key.slice(8))]:null;
    if(compare.value)pair=key.startsWith('fixed:')?{fixed:key,contract:compare.value}:{contract:key,fixed:compare.value};
    const keys=pair?[pair.fixed,pair.contract]:key?[key]:[];
    const selection=selectHistory(history,{keys,month:month.value,query:search.value,unassigned:key==='filter:unassigned'});
    items=selection.rows;
    info.replaceChildren();
    if(pair){
      const count=id=>items.filter(row=>row.parts.some(p=>p.owners.has(id))).length;
      const fixed=count(pair.fixed),contract=count(pair.contract);
      const common=fixed+contract-items.length;
      info.append(el('strong',fixed+' beim Posten · '+contract+' beim Vertrag · '+common+' in beiden'),
        el('span','Jede Zahlung zählt hier einmal. Wenn beide Posten zusammengehören, kannst du im Vertrag „Vorhandenen Fixkostenposten ersetzen“ wählen.'),
        button('Vertrag prüfen',()=>{
          const c=getState().contracts.find(c=>c.id===pair.contract);
          dialog.close();
          editContract(c);
          $('contract-linked').focus();
          $('contract-linked').scrollIntoView({block:'center'});
        }));
    }else if(key){
      history.pairs.forEach((p,i)=>{
        if(key===p.fixed||key===p.contract)info.append(button('Mit '+(key===p.fixed?'Vertrag „'+p.contractName:'Fixkosten „'+p.name)+'“ vergleichen',()=>{
          plan.value='compare:'+i;changePlan();
        }));
      });
    }
    info.hidden=!info.childElementCount;
    $('history-count').textContent=items.length+(items.length===1?' Buchung':' Buchungen');
    $('history-total').textContent=eur(selection.total/100);
    cursor=0;
    list.replaceChildren();
    if(!items.length)list.append(el('p','Keine Buchungen in dieser Auswahl.','empty'));
    appendPage();
    $('history-scroll').scrollTop=0;
  }
  function appendPage(){
    const stop=Math.min(cursor+40,items.length);
    for(;cursor<stop;cursor++){
      const row=items[cursor],b=row.booking;
      const item=el('article',undefined,'history-payment');
      const title=el('div',undefined,'history-title');
      const name=el('div');
      name.append(el('strong',b.payee||'Ohne Namen'),el('small',b.date+(b.splits?.length?' · Teilbetrag':' ')));
      title.append(bookingIcon(b,getState()),name,el('strong',eur(-row.cents/100)));
      item.append(title);
      for(const part of row.parts){
        const tags=el('div',undefined,'history-tags');
        if(!part.owners.size)tags.append(el('span',b.assignmentPending?'Zuordnung prüfen':'Ohne Zuordnung'));
        for(const [key,reason] of part.owners){
          const p=history.plans.get(key);
          tags.append(el('span',p.type+' · '+p.name+' · '+reason));
        }
        item.append(tags,el('small',part.category+(row.parts.length>1?' · '+eur(part.cents/100):'')));
      }
      if(b.purpose)item.append(el('p',b.purpose));
      item.append(button('Buchungsdetails',()=>openBooking(row.index)));
      list.append(item);
    }
    more.hidden=cursor>=items.length;
    more.textContent='Weitere Buchungen ('+(items.length-cursor)+')';
  }

  $('fixed-history-open').onclick=()=>open();
  $('history-close').onclick=()=>dialog.close();
  more.onclick=appendPage;
  plan.onchange=changePlan;
  compare.onchange=month.onchange=search.oninput=refresh;
  dialog.onclose=()=>{
    if(dialog.open)return;
    list.replaceChildren();
    info.replaceChildren();
    history=items=null;
  };
  return {historyButton,showPairs,close:()=>dialog.close()};
}
