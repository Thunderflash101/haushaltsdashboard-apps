import {cents,flowKind} from './finance.mjs';
import {isProcessor} from './booking-icons.mjs';

const norm=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('de').replace(/\s+/gu,' ');
const cycles={monatlich:1,zweimonatlich:2,vierteljährlich:3,halbjährlich:6,jährlich:12};
const mandate=b=>norm(b.purpose).match(/\b(?:mref|mandatsreferenz)\s*[:+]?\s*([\w./-]{4,})/u)?.[1];
const account=b=>norm(b.account).replace(/\s/g,'');
export const linked=b=>!!b.contractId||Number.isInteger(b.fixedIndex);
export const targetKey=b=>b.contractId||(Number.isInteger(b.fixedIndex)?'fixed:'+b.fixedIndex:'');
export const fitsPlan=(b,f)=>b.contractId?b.contractId===f.contractId:
  Number.isInteger(b.fixedIndex)&&!f.contractId&&b.fixedIndex===f.fixedIndex;
export const recipientKey=b=>JSON.stringify([norm(b.payee),account(b)]);
export const sameRecipient=(a,b)=>!!norm(a.payee)&&recipientKey(a)===recipientKey(b);
export const eligible=b=>b.amount<0&&(!b.currency||b.currency==='EUR')&&!b.splits?.length&&
  !b.transferPeerId&&!b.refund&&flowKind(b.category,b.flowType)==='expense'&&!b.forecastOneOff;
export const reviewLabel='Zuordnung prüfen';

// Fixed plans use the same persistent, append-only indices as linkedFixedIndex.
// A contract that replaces a plan is the only selectable destination for it.
export function destinations(state){
  const contracts=state.contracts||[],replaced=new Set(contracts.map(c=>c.linkedFixedIndex));
  const result=contracts.map(c=>({...c,fixedIndex:undefined,key:c.id,cycle:c.cycleMonths}));
  (state.fixed||[]).forEach((f,index)=>{
    if(replaced.has(index)||f.status==='Nein')return;
    const cycle=cycles[f.rhythm]||0;
    result.push({...f,id:undefined,key:'fixed:'+index,fixedIndex:index,cycle,amount:Number(f.monthly)*cycle});
  });
  return result;
}

export function linkPatch(target,automatic=false){
  const patch={contractId:target?.id,fixedIndex:target?.fixedIndex,assignmentAuto:target&&automatic||undefined,
    assignmentPending:undefined};
  if(target)Object.assign(patch,{category:target.category,fixed:'Ja',categoryManual:!automatic,
    fixedManual:!automatic,categoryAuto:automatic,fixedAuto:automatic});
  return patch;
}

function kind(text){
  const words=norm(text),kita=/\b(?:kita|kindergarten|kindertagesstätte|kindertagesstaette|elternbeitrag)/.test(words),
    tax=/\bgrundsteuer/.test(words);
  return kita&&tax?'mixed':kita?'kita':tax?'tax':'';
}
const meal=purpose=>/\b(?:essensgeld|mittagessen|verpflegung|schulessen)/.test(purpose);
export function excludesPlan(b,plan){
  if(linked(b))return false;
  if(b.assignmentPending)return true;
  const type=kind(plan.name)||kind(plan.category);
  if(!type)return false;
  const purpose=norm(b.purpose),topic=kind(purpose);
  return meal(purpose)||!!topic&&topic!==type;
}

function due(t,b){
  const month=Number(b.date.slice(3,5));
  return t.cycle===1||!!(t.cycle&&t.anchorMonth&&(month-t.anchorMonth+12)%t.cycle===0);
}
function inTerm(t,b){
  const date=b.date.split('.').reverse().join('-');
  return t.status!=='ended'&&t.matchMode!=='manual'&&(!t.startDate||date>=t.startDate)&&
    (!t.endDate||date<=t.endDate||t.status==='active'&&t.renewalMonths>0);
}

// A recommendation never writes to the original booking. Manual examples are
// scoped to one account and recipient, and cannot train themselves recursively.
export function recommend(b,targets,examples=[]){
  const payee=norm(b.payee),purpose=norm(b.purpose);
  if(!eligible(b)||payee.length<3||isProcessor(b)||meal(purpose))return null;
  const refs=new Set(),known=new Map(),reference=mandate(b);
  for(const x of examples){
    if(x===b||!sameRecipient(x,b)||!linked(x)||x.assignmentAuto||!eligible(x))continue;
    const key=targetKey(x);
    if(reference&&reference===mandate(x))refs.add(key);
    if(!known.has(key))known.set(key,new Set());
    known.get(key).add(cents(-x.amount));
  }
  const candidates=targets.filter(t=>{
    if(!inTerm(t,b))return false;
    const hint=norm(t.matchKeyword),provider=norm(t.provider);
    if(known.has(t.key))return true;
    if(hint.length>=4&&(payee.includes(hint)||purpose.includes(hint)))return true;
    // A precise search string must not be bypassed just because a provider is shared.
    if(hint&&hint!==provider)return false;
    return (provider.length>=4&&payee.includes(provider))||norm(t.name).includes(payee);
  });
  if(!candidates.length)return null;
  const pending={reason:'Kein eindeutiger Treffer'};
  const byKind=kind(purpose);
  const specific=candidates.filter(t=>{
    const hint=norm(t.matchKeyword),name=norm(t.name);
    return refs.has(t.key)||byKind&&byKind===(kind(t.name)||kind(t.category))||
      [hint,name].some(s=>s.length>=4&&!payee.includes(s)&&purpose.includes(s));
  });
  if(byKind==='mixed'||specific.length>1)return pending;
  if(specific.length===1){
    const target=specific[0],type=kind(target.name)||kind(target.category);
    if(byKind&&type&&byKind!==type)return pending;
    return {target,reason:refs.has(target.key)?'Mandatsreferenz':'Verwendungszweck'};
  }
  if(byKind)return pending;
  const amount=cents(-b.amount);
  const exact=candidates.filter(t=>known.get(t.key)?.has(amount)||Math.abs(cents(t.amount)-amount)<=Math.floor(t.cycle/2));
  if(exact.length===1&&(!exact[0].anchorMonth||due(exact[0],b)))return {target:exact[0],reason:'Empfänger und Betrag'};
  if(exact.length>1){
    const timely=exact.filter(t=>due(t,b));
    if(timely.length===1&&exact.every(t=>t.cycle===1||t.anchorMonth))return {target:timely[0],reason:'Betrag und Rhythmus'};
  }
  if(!exact.length){
    const close=candidates.filter(t=>due(t,b)&&Math.abs(cents(t.amount)-amount)<=cents(t.amount)*.08);
    if(close.length===1)return {target:close[0],reason:'Betrag und Fälligkeitsmonat'};
  }
  return pending;
}

export function assignIncoming(state,rows){
  const targets=destinations(state);
  if(!targets.length)return;
  const examples=new Map();
  for(const x of state.bookings){
    if(!linked(x)||x.assignmentAuto)continue;
    const key=recipientKey(x);
    if(!examples.has(key))examples.set(key,[]);
    examples.get(key).push(x);
  }
  for(const b of rows){
    if(linked(b)||b.categoryManual||b.fixedManual||b.reviewed)continue;
    const suggestion=recommend(b,targets,examples.get(recipientKey(b)));
    if(!suggestion)continue;
    if(!suggestion.target){
      b.assignmentPending=true;
      b.reviewReason=reviewLabel;
      continue;
    }
    Object.assign(b,linkPatch(suggestion.target,true));
    if(b.reviewReason==='Kategorie prüfen'||b.reviewReason==='Mögliche Fixkostenänderung')b.reviewReason=null;
  }
}
