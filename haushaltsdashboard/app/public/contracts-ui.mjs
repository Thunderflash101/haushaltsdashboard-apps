import {bookingIcon,planIcon} from './booking-icons.mjs';
import {validateContracts,contractTerm,contractHistories,contractSuggestions,calendarEntry,validateContractLinks} from './contracts.mjs';
import {purposePreview,isPayPal} from './booking-text.mjs';
import {learnPatterns} from './learning.mjs';
import {berlinToday,validateFinanceState,applyContributionRules} from './finance.mjs';
const $=id=>document.getElementById(id),eur=n=>new Intl.NumberFormat('de-DE',{style:'currency',currency:'EUR'}).format(n||0),date=s=>s?s.split('-').reverse().join('.'):'Nicht hinterlegt';
function el(tag,attrs={},children=[]){const e=document.createElement(tag);for(const [key,value] of Object.entries(attrs)){if(key==='text')e.textContent=value;else if(key==='class')e.className=value;else e.setAttribute(key,value);}e.append(...children);return e;}
function contractId(){
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  bytes[6]=(bytes[6]&15)|64;
  bytes[8]=(bytes[8]&63)|128;
  const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
export function createContractsUI({getState,getAccount,save,renderAll}){
  let editing=null,template=null,pendingBooking=null,bookingIndex=null;
  const scoped=()=>{const state=getState(),account=String(getAccount()||'').replace(/\s/g,'').toUpperCase();return {...state,bookings:state.bookings.filter(b=>!account||!b.account||String(b.account).replace(/\s/g,'').toUpperCase()===account)};};
  function commit(contracts,index=null,id=null){
    const state=getState(),bookings=index===null?state.bookings:state.bookings.map((b,i)=>{if(i!==index)return b;const next={...b};if(id)next.contractId=id;else delete next.contractId;return next;});
    const error=validateContracts(contracts)||validateContractLinks({...state,contracts,bookings});if(error){$('contract-error').textContent=error;$('booking-contract-error').textContent=error;return false;}
    state.contracts=contracts;state.bookings=bookings;save();renderAll();return true;
  }
  function render(){
    const state=scoped(),contracts=state.contracts||[],today=berlinToday(),history=contractHistories(contracts,state.bookings,today),query=$('contract-search').value.toLocaleLowerCase('de'),filter=$('contract-filter').value;
    const rows=contracts.map(c=>({c,term:contractTerm(c,today),history:history.get(c.id)})),live=rows.filter(r=>!r.term.ended&&(!r.c.startDate||r.c.startDate<=today)),monthly=live.reduce((n,r)=>n+r.history.projectedAmount/r.c.cycleMonths,0);
    $('contracts-count').textContent=live.length;$('contracts-monthly').textContent=eur(monthly);$('contracts-yearly').textContent=eur(monthly*12)+' / Jahr · hochgerechnet';$('contracts-deadlines').textContent=rows.filter(r=>r.term.alert==='soon').length;$('contracts-prices').textContent=live.filter(r=>r.history.pending).length;
    const list=$('contract-list');list.replaceChildren();const shown=rows.filter(r=>(!query||[r.c.name,r.c.provider,r.c.number].some(s=>String(s||'').toLocaleLowerCase('de').includes(query)))&&(filter==='all'||filter==='ended'?filter!=='ended'||r.term.ended:filter==='active'?!r.term.ended:r.term.alert==='soon'||r.term.alert==='missed'||r.history.pending||r.history.ambiguous));
    shown.sort((a,b)=>(a.term.deadline||'9999').localeCompare(b.term.deadline||'9999')||a.c.name.localeCompare(b.c.name,'de'));
    for(const {c,term,history:h} of shown){
      const edit=el('button',{type:'button',class:'btn small',text:'Bearbeiten'});edit.addEventListener('click',()=>open(c));
      const card=el('article',{class:'contract-card'},[el('div',{class:'section-row'},[el('div',{class:'plan-identity'},[planIcon(c,state),el('div',{},[el('h3',{text:c.name}),el('p',{class:'quiet',text:c.provider+(c.number?' · '+c.number:'')})])]),el('span',{class:'pill '+(term.ended?'':c.status==='cancelled'?'maybe':'yes'),text:term.ended?'Beendet':c.status==='cancelled'?'Gekündigt':'Laufend'})]),el('div',{class:'contract-amount'},[el('strong',{text:eur(h.projectedAmount)}),el('span',{text:c.cycleMonths===1?' / Monat':` / ${c.cycleMonths} Monate`})]),el('p',{class:'note',text:`${eur(h.projectedAmount/c.cycleMonths)} normalisiert / Monat · ${c.category}`}),el('p',{class:'quiet',text:`Laufzeitende: ${date(term.end)}`})]);
      if(term.deadline)card.append(el('p',{class:term.alert==='soon'||term.alert==='missed'?'notice':'note',text:`Kündigungsfrist: ${date(term.deadline)}${term.alert==='missed'?' · Frist verstrichen':term.days===0?' · heute':` · in ${term.days} Tagen`}`}));else card.append(el('p',{class:'note',text:term.ended?'Keine weiteren Zahlungen in der Prognose eingeplant.':c.status==='cancelled'?'Kündigung vermerkt · Ende '+date(term.end):'Kündigungsfrist noch nicht hinterlegt.'}));
      card.append(el('p',{class:'note',text:(c.costOwner==='joern'?'Nur '+(state.people?.first||'Person 1'):c.costOwner==='bettina'?'Nur '+(state.people?.second||'Person 2'):'Gemeinsam')+(c.showInFixed===false?' · Nicht in der Fixkostenliste':' · In der Fixkostenliste')}));
      if(c.cancellationSent)card.append(el('p',{class:'quiet',text:'Kündigung versendet: '+date(c.cancellationSent)}));
      if(h.pending){const delta=h.latest.amount-c.amount,accept=el('button',{type:'button',class:'btn small',text:'Letzten Betrag als Planbetrag übernehmen'});accept.addEventListener('click',()=>commit(contracts.map(x=>x.id===c.id?{...x,amount:h.latest.amount}:x)));card.append(el('div',{class:'notice'},[el('strong',{text:`Betrag ${delta>0?'gestiegen':'gesunken'}: ${delta>0?'+':''}${eur(delta)}`}),el('p',{text:`Gespeichert ${eur(c.amount)} → gebucht ${eur(h.latest.amount)} am ${h.latest.date}. ${c.priceMode==='observed'?'Die Prognose verwendet bereits den beobachteten Betrag.':'Die Prognose verwendet deinen Planbetrag.'}`}),accept]));}
      if(h.ambiguous)card.append(el('p',{class:'notice',text:'Buchungszuordnung uneindeutig – Suchtext prüfen.'}));
      const details=el('details',{class:'details'},[el('summary',{text:`Buchungen & Preisentwicklung (${h.rows.length})`})]);
      if(!h.rows.length)details.append(el('p',{text:'Noch keine passende Abbuchung gefunden. Suchtext, Kategorie und Importhistorie prüfen.'}));
      if(h.ambiguous)details.append(el('p',{class:'notice',text:`${h.ambiguous} Buchungsteile sind zwischen mehreren Verträgen uneindeutig und wurden nicht zugeordnet. Suchtext beispielsweise um die Mandatsreferenz präzisieren.`}));
      for(const change of h.changes)details.append(el('p',{text:`${change.date}: ${eur(change.before)} → ${eur(change.after)} (${change.delta>0?'+':''}${eur(change.delta)} / ${change.percent.toFixed(1)} %)`}));
      const table=el('table'),body=el('tbody');table.append(body);for(const r of [...h.rows].reverse().slice(0,60))body.append(el('tr',{},[el('td',{text:r.date}),el('td',{text:r.payee}),el('td',{class:'right',text:eur(r.amount)})]));details.append(el('div',{class:'table-wrap'},[table]));if(h.rows.length>60)details.append(el('p',{class:'note',text:'Die letzten 60 Buchungen sind dargestellt.'}));if(c.notes)details.append(el('p',{text:c.notes}));card.append(details);
      const actions=el('div',{class:'actions section'},[edit]);if(term.deadline){const calendar=el('button',{type:'button',class:'btn small',text:'Frist als Kalendertermin'});calendar.addEventListener('click',()=>{const blob=new Blob([calendarEntry(c,term.deadline)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),a=el('a',{href:url,download:'Vertragsfrist_'+c.id+'.ics'});a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});actions.append(calendar);}card.append(actions);list.append(card);
    }
    if(!shown.length)list.append(el('p',{class:'empty',text:contracts.length?'Keine Verträge in dieser Auswahl.':'Noch keine Verträge angelegt. Übernimm unten einen Vorschlag oder lege einen Vertrag an.'}));
    const box=$('contract-suggestions');box.replaceChildren();const learning=state.forecast?.automatic===false?{fixed:[]}:learnPatterns(state,today);for(const s of contractSuggestions(state,learning)){const button=el('button',{type:'button',class:'btn small',text:'Als Vertrag übernehmen'});button.addEventListener('click',()=>open(null,s));box.append(el('div',{class:'list-row'},[el('div',{class:'plan-identity'},[planIcon(s,state),el('div',{},[el('strong',{text:s.name}),el('small',{text:`${eur(s.amount)} je ${s.cycleMonths} Monat(e) · ${s.confidence}${s.sources.length?' · '+s.sources.length+' Quellbuchungen':''}`})])]),button]));}if(!box.children.length)box.append(el('p',{class:'note',text:'Keine weiteren eindeutigen Vorschläge. Ein Vertrag kann jederzeit manuell angelegt werden.'}));
  }
  function open(c=null,suggestion=null,linkIndex=null){pendingBooking=linkIndex;
    editing=c?.id||null;template=c||suggestion||{};const state=getState(),v={name:'',provider:'',category:'Sonstiges',amount:'',cycleMonths:1,dueDay:1,anchorMonth:Number(berlinToday().slice(5,7)),matchKeyword:'',matchMode:'text',number:'',notes:'',priceMode:'observed',status:'active',startDate:'',endDate:'',deadline:'',cancellationSent:'',renewalMonths:0,noticeValue:null,noticeUnit:'months',linkedFixedIndex:null,...template,costOwner:template.costOwner||state.fixed[template.linkedFixedIndex]?.costOwner||'shared'};
    $('contract-dialog-title').textContent=c?'Vertrag bearbeiten':suggestion?'Vorschlag als Vertrag prüfen':'Vertrag hinzufügen';$('contract-error').textContent='';
    const categories=[...new Set(['Sonstiges',...(state.categories||[]),v.category])];$('contract-category').replaceChildren(...categories.map(name=>el('option',{value:name,text:name})));
    $('contract-anchor').replaceChildren(...Array.from({length:12},(_,i)=>el('option',{value:i+1,text:new Intl.DateTimeFormat('de-DE',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2026,i,1)))})));
    $('contract-linked').replaceChildren(el('option',{value:'',text:'Keinen bestehenden Posten ersetzen'}),...state.fixed.map((f,index)=>el('option',{value:index,text:f.name})));
    for(const [id,key] of Object.entries({name:'name',provider:'provider',category:'category',amount:'amount',cycle:'cycleMonths',day:'dueDay',anchor:'anchorMonth',match:'matchKeyword','match-mode':'matchMode',number:'number',notes:'notes','price-mode':'priceMode',status:'status',start:'startDate',end:'endDate',deadline:'deadline',sent:'cancellationSent',renewal:'renewalMonths',notice:'noticeValue','notice-unit':'noticeUnit',linked:'linkedFixedIndex'}))$('contract-'+id).value=v[key]??'';
    for(const [value,key] of [['joern','first'],['bettina','second']])$('contract-owner').querySelector(`option[value="${value}"]`).textContent='Nur '+(state.people?.[key]||(key==='first'?'Person 1':'Person 2'));$('contract-owner').value=v.costOwner;$('contract-show-fixed').checked=v.showInFixed!==false;
    $('contract-match').required=$('contract-match-mode').value!=='manual';$('contract-dialog').showModal();
  }
  $('contract-match-mode').addEventListener('change',()=>{$('contract-match').required=$('contract-match-mode').value!=='manual';});
  $('contract-add').addEventListener('click',()=>open());for(const id of ['contract-close','contract-cancel'])$(id).addEventListener('click',()=>$('contract-dialog').close());
  for(const id of ['contract-search','contract-filter'])$(id).addEventListener(id==='contract-search'?'input':'change',render);
  $('contract-form').addEventListener('submit',event=>{event.preventDefault();const c={id:editing||contractId(),patternId:template.patternId||'',name:$('contract-name').value.trim(),provider:$('contract-provider').value.trim(),category:$('contract-category').value,amount:Number($('contract-amount').value),cycleMonths:Number($('contract-cycle').value),dueDay:Number($('contract-day').value),anchorMonth:Number($('contract-anchor').value),matchKeyword:$('contract-match').value.trim(),matchMode:$('contract-match-mode').value,costOwner:$('contract-owner').value,showInFixed:$('contract-show-fixed').checked,number:$('contract-number').value.trim(),notes:$('contract-notes').value.trim(),priceMode:$('contract-price-mode').value,status:$('contract-status').value,startDate:$('contract-start').value,endDate:$('contract-end').value,deadline:$('contract-deadline').value,cancellationSent:$('contract-sent').value,renewalMonths:Number($('contract-renewal').value),noticeValue:$('contract-notice').value===''?null:Number($('contract-notice').value),noticeUnit:$('contract-notice-unit').value,linkedFixedIndex:$('contract-linked').value===''?null:Number($('contract-linked').value)};const contracts=[...(getState().contracts||[])],index=contracts.findIndex(x=>x.id===editing);if(index<0)contracts.push(c);else contracts[index]=c;if(commit(contracts,pendingBooking,pendingBooking===null?null:c.id))$('contract-dialog').close();});
  function openBooking(index){
    bookingIndex=index;const state=getState(),b=state.bookings[index],canLink=b.amount<0&&!b.splits?.length&&!b.transferPeerId,select=$('booking-contract-select');
    const eligible=b.amount>0&&!b.refund&&!b.transferPeerId&&!b.splits?.length&&b.flowType!=='investment'&&b.flowType!=='refund';
    $('booking-contribution-fields').hidden=!(b.amount>0);$('booking-contribution').checked=!!b.householdContribution;$('booking-contribution').disabled=!eligible;$('booking-contribution-rule').checked=false;$('booking-contribution-rule').disabled=!eligible||!b.payee.trim();$('booking-contribution-save').disabled=!eligible;$('booking-contribution-label').textContent='Kostenbeteiligung von '+(state.people?.second||'Person 2');$('booking-contract-fields').hidden=b.amount>=0;$('booking-contract-save').hidden=b.amount>=0;
    $('booking-contract-info').textContent=`${b.date} · ${b.payee} · ${eur(b.amount)}`;
    $('booking-contract-info').prepend(bookingIcon(b,state));
    $('booking-purpose-full').textContent=b.purpose||b.booking||'Kein Verwendungszweck übermittelt.';
    $('booking-purpose-note').textContent=isPayPal(b)?'Dies sind die von Bank/Import gelieferten Daten. Fehlt der Händlername auch hier, lässt er sich aus der Zahlungsnummer nicht zuverlässig ableiten.':'';
    select.replaceChildren(el('option',{value:'',text:'Keine direkte Vertragszuordnung'}),...(state.contracts||[]).map(c=>el('option',{value:c.id,text:c.name+' · '+c.provider})));select.value=b.contractId||'';select.disabled=!canLink;
    $('booking-contract-save').disabled=!canLink;$('booking-contract-new').disabled=!canLink;$('booking-contract-error').textContent='';
    $('booking-contract-note').textContent=canLink?'Die Zuordnung gilt nur für diese Buchung. Im Vertrag kann automatische Suche nach Händler/Suchtext oder ausschließlich manuelle Zuordnung gewählt werden.':b.amount>=0?'Direkte Vertragszuordnung ist für Abbuchungen vorgesehen.':'Bei aufgeteilten oder bereits als Umbuchung verknüpften Zahlungen ist keine direkte Gesamtzuordnung möglich.';
    $('booking-contract-dialog').showModal();
  }
  $('booking-contribution-save').addEventListener('click',()=>{
    if(bookingIndex===null)return;const state=getState(),bookings=state.bookings.map(b=>({...b})),b=bookings[bookingIndex];b.householdContribution=$('booking-contribution').checked;
    const payees=[...(state.contributionPayees||[])];if(b.householdContribution&&$('booking-contribution-rule').checked&&b.payee.trim())payees.push(b.payee.trim());
    const contributionPayees=[...new Set(payees)];applyContributionRules(bookings,contributionPayees);const next={...state,bookings,contributionPayees},error=validateFinanceState(next);
    if(error){$('booking-contract-error').textContent=error;return;}state.bookings=bookings;state.contributionPayees=contributionPayees;save();$('booking-contract-dialog').close();renderAll();
  });
  for(const id of ['booking-contract-close','booking-contract-cancel'])$(id).addEventListener('click',()=>$('booking-contract-dialog').close());
  $('booking-contract-save').addEventListener('click',()=>{if(bookingIndex===null)return;if(commit(getState().contracts||[],bookingIndex,$('booking-contract-select').value||null))$('booking-contract-dialog').close();});
  $('booking-contract-new').addEventListener('click',()=>{const b=getState().bookings[bookingIndex],preview=purposePreview(b),payPal=isPayPal(b),merchant=payPal&&preview!==String(b.purpose||b.booking||'')?preview:'';$('booking-contract-dialog').close();open(null,{name:merchant.slice(0,80)||(payPal?'PayPal-Vertrag':b.payee),provider:merchant.slice(0,100)||b.payee,category:b.category||'Sonstiges',amount:Math.abs(b.amount),cycleMonths:1,dueDay:Number(b.date.slice(0,2)),anchorMonth:Number(b.date.slice(3,5)),matchKeyword:payPal?merchant.slice(0,100):b.payee,matchMode:payPal&&!merchant?'manual':'text'},bookingIndex);});
  return {render,open,openBooking};
}
