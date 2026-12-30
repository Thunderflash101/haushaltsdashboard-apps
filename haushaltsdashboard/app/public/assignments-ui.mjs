import {destinations,eligible,linked,linkPatch,recommend,recipientKey,sameRecipient,targetKey,reviewLabel} from './assignments.mjs';
import {validateFinanceState} from './finance.mjs';
import {validateContractLinks} from './contracts.mjs';
import {matchesSearch} from './booking-tools.mjs';

const $=id=>document.getElementById(id);
const money=new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'});
const cycle={1:'monatlich',2:'alle 2 Monate',3:'vierteljährlich',6:'halbjährlich',12:'jährlich'};
function options(select,targets,empty,value){
  select.replaceChildren(new Option(empty,''),...targets.map(t=>{
    const type=t.id?'Vertrag':'Fixkosten';
    const detail=t.cycle?money.format(t.amount)+' '+cycle[t.cycle]:'';
    return new Option([t.name,t.provider,type,detail,t.status==='ended'?'beendet':''].filter(Boolean).join(' · '),t.key);
  }));
  select.value=value||'';
}
function line(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}

export function setupAssignments({getState,changeBookings}){
  const dialog=$('assignment-dialog'),recipient=$('assignment-recipient'),target=$('assignment-target');
  const list=$('assignment-rows'),next=$('assignment-next'),back=$('assignment-back'),suggested=$('assignment-suggested');
  const single=$('booking-contract-select'),singleDialog=$('booking-contract-dialog');
  let groups,targets,examples,rows,preview;
  const destination=key=>targets.find(t=>t.key===key);
  const oldName=b=>destination(targetKey(b))?.name||getState().fixed[b.fixedIndex]?.name||'Ohne feste Verknüpfung';
  function load(){
    const state=getState();
    targets=destinations(state);
    examples=state.bookings.filter(b=>linked(b)&&!b.assignmentAuto);
  }
  function apply(selected,t,modal,error){
    const state=getState(),bookings=state.bookings.slice(),updates=[];
    for(const {b,index} of selected){
      if(bookings[index]!==b||t&&!eligible(b)){
        $(error).textContent='Buchung hat sich geändert. Bitte erneut öffnen.';
        return;
      }
      const patch=linkPatch(t);
      if(t&&b.reviewReason===reviewLabel)patch.reviewed=true;
      bookings[index]={...b,...patch};
      updates.push({index,patch});
    }
    const candidate={...state,bookings};
    const message=validateContractLinks(candidate)||validateFinanceState(candidate);
    if(message){$(error).textContent=message;return;}
    modal.close();
    if(singleDialog.open)singleDialog.close();
    changeBookings(updates,t?selected.length+' × '+t.name+' zugeordnet':'Verknüpfung gelöst');
  }
  function openSingle(index){
    load();
    const b=getState().bookings[index],key=targetKey(b);
    const refund=b.financeId&&getState().bookings.some(x=>x.refund?.targetId===b.financeId);
    const allowed=eligible(b)&&!refund;
    const hint=allowed&&recommend(b,targets,examples);
    const original=destination(key);
    options(single,targets,'Keine direkte Zuordnung',original?.key);
    const note=$('booking-contract-note'),save=$('booking-contract-save'),use=$('assignment-use');
    single.disabled=!allowed&&!key;
    if(!allowed)for(const option of single.options)option.disabled=!!option.value;
    $('booking-contract-new').disabled=!allowed;
    $('assignment-related').hidden=!allowed||!b.payee.trim()||!targets.length;
    $('assignment-related').onclick=()=>openBatch(b,single.value);
    $('booking-contract-error').textContent='';
    use.hidden=!hint?.target||key===hint?.target?.key;
    if(!use.hidden){
      use.textContent='Vorschlag wählen · '+hint.target.name+' ('+hint.reason+')';
      use.onclick=()=>{single.value=hint.target.key;single.onchange();};
    }
    single.onchange=()=>{
      const t=destination(single.value);
      save.disabled=!allowed&&!!t||!t&&!key;
      note.textContent=!allowed?'Nur einzelne Ausgaben ohne Aufteilung, Erstattung, Umbuchung oder Einmal-Markierung lassen sich zuordnen.':
        t?'Nur diese Buchung · Kategorie „'+t.category+'“ · Fixkosten „Sicher“. Die manuelle Auswahl hat Vorrang.':
        key?'Die direkte Zuordnung wird gelöst. Kategorie und Fixkostenstatus bleiben erhalten.':
        hint&&!hint.target?'Mehrdeutig. Bitte Zweck und Betrag prüfen.':'Wähle einen Vertrag oder einen Fixkostenposten.';
    };
    single.onchange();
    save.onclick=()=>apply([{b,index}],destination(single.value),singleDialog,'booking-contract-error');
  }

  function openBatch(seed=null,value=''){
    load();
    groups=[];
    const state=getState(),query=$('booking-search').value.trim(),map=new Map();
    const refunded=new Set(state.bookings.map(b=>b.refund?.targetId).filter(Boolean));
    state.bookings.forEach((b,index)=>{
      if(!eligible(b)||!b.payee.trim()||refunded.has(b.financeId)||seed&&!sameRecipient(seed,b))return;
      const key=recipientKey(b);
      if(!map.has(key))map.set(key,[]);
      map.get(key).push({index,b});
    });
    groups=[...map.values()].sort((a,b)=>a[0].b.payee.localeCompare(b[0].b.payee,'de'));
    const matches=groups.filter(g=>g.some(r=>matchesSearch(r.b,query)));
    recipient.replaceChildren(new Option('Empfänger wählen',''),...groups.map((g,i)=>{
      const b=g[0].b;
      return new Option(b.payee+(b.account?' · •••• '+b.account.slice(-4):'')+' ('+g.length+')',i);
    }));
    if(groups.length===1)recipient.value='0';
    else if(query&&matches.length===1)recipient.value=String(groups.indexOf(matches[0]));
    options(target,targets,'Ziel wählen',value);
    $('assignment-error').textContent='';
    refresh();
    dialog.showModal();
  }
  function refresh(){
    const group=groups[recipient.value]||[],t=destination(target.value);
    const history=examples.filter(x=>group.length&&sameRecipient(x,group[0].b));
    rows=group.map(r=>({...r,hint:recommend(r.b,targets,history),checked:false}))
      .sort((a,b)=>b.b.date.split('.').reverse().join('').localeCompare(a.b.date.split('.').reverse().join('')));
    for(const r of rows){
      const b=r.b;
      r.protected=linked(b)&&!b.assignmentAuto||b.categoryManual||b.fixedManual||b.reviewed;
      r.done=!!t&&targetKey(b)===t.key&&b.category===t.category&&b.fixed==='Ja';
      r.match=!!t&&!r.done&&!r.protected&&r.hint?.target===t;
    }
    render(false);
  }
  function render(confirm){
    preview=confirm;
    const t=destination(target.value);
    $('assignment-fields').hidden=confirm;
    back.textContent=confirm?'Zurück':'Abbrechen';
    $('assignment-summary').textContent=confirm?
      rows.find(r=>r.checked).b.payee+' → '+t.name+' · Kategorie „'+t.category+'“ · Fixkosten „Sicher“':
      !targets.length?'Lege zuerst einen Vertrag oder Fixkostenposten an.':
      !groups.length?'Keine geeigneten Abbuchungen vorhanden.':
      'Alle Monate des gewählten Empfängers und Kontos. Manuelle Zuordnungen kannst du einzeln auswählen.';
    const count=rows.filter(r=>r.match).length;
    suggested.hidden=confirm||!count;
    suggested.textContent='Passende Vorschläge auswählen ('+count+')';
    suggested.onclick=()=>{for(const r of rows)if(r.match)r.checked=true;render(false);};
    list.replaceChildren();
    for(const r of rows){
      if(confirm&&!r.checked)continue;
      const {b,hint}=r,card=document.createElement('label');
      const info=document.createElement('span');
      if(!confirm){
        const check=document.createElement('input');
        check.type='checkbox';check.checked=r.checked;check.disabled=r.done||!t;
        check.onchange=()=>{r.checked=check.checked;updateCount();};
        card.append(check);
      }
      info.append(line('strong',b.date+' · '+money.format(b.amount)),line('small',b.purpose||'Ohne Verwendungszweck'));
      info.append(line('span',oldName(b)+' · '+b.category));
      if(confirm)info.append(line('b','→ '+t.name+' · '+t.category));
      else if(r.done)info.append(line('b','Bereits zugeordnet'));
      else if(hint?.target)info.append(line('b','Vorschlag · '+hint.target.name+' · '+hint.reason));
      else if(hint)info.append(line('small',hint.reason));
      if(r.protected&&!r.done)info.append(line('small','Manuell bearbeitet oder geprüft'));
      card.append(info);
      list.append(card);
    }
    updateCount();
    list.scrollTop=0;
    dialog.querySelector('.modal-body').scrollTop=0;
  }
  function updateCount(){
    const n=rows.filter(r=>r.checked).length;
    next.disabled=!n;
    next.textContent=(preview?'Zuordnen':'Vorschau')+' ('+n+')';
  }
  next.onclick=()=>preview?apply(rows.filter(r=>r.checked),destination(target.value),dialog,'assignment-error'):render(true);
  back.onclick=()=>preview?render(false):dialog.close();
  recipient.onchange=()=>{target.value='';refresh();};
  target.onchange=refresh;
  $('assignment-close').onclick=()=>dialog.close();
  $('assignment-open').onclick=()=>openBatch();
  return {openSingle};
}
