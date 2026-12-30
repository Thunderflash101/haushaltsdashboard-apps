import {cents,flowKind} from './finance.mjs';
import {bookingEdit} from './booking-tools.mjs';
import {isProcessor} from './booking-icons.mjs';

export const norm=value=>String(value??'').normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('de');
export const cycles={1:'monatlich',3:'vierteljährlich',6:'halbjährlich',12:'jährlich'};
const month=b=>Number(b.date.slice(6))*12+Number(b.date.slice(3,5));
const day=b=>Number(b.date.slice(0,2));
const unique=values=>[...new Set(values.filter(Boolean))];
const sortDate=(a,b)=>month(b.b)-month(a.b)||day(b.b)-day(a.b);

// No amounts, account names or payees are built into the classification.
export function groupSeries(bookings){
  const groups=new Map(),refundTargets=new Set(bookings.map(b=>b.refund?.targetId).filter(Boolean));
  bookings.forEach((b,index)=>{
    const payee=norm(b.payee);
    if(!payee||!(b.amount<0)||b.currency&&b.currency!=='EUR'||cents(-b.amount)<=0)return;
    const locked=!!(b.forecastOneOff||b.splits?.length||b.contractId||b.fixedIndex!==undefined||b.refund||b.transferPeerId||refundTargets.has(b.financeId)||
      flowKind(b.category,b.flowType)!=='expense');
    const key=JSON.stringify([payee,cents(-b.amount)]);
    if(!groups.has(key))groups.set(key,{payee:b.payee.trim(),amount:cents(-b.amount)/100,rows:[]});
    groups.get(key).rows.push({b,index,locked,manual:!!(b.categoryManual||b.fixedManual||b.flowManual)});
  });
  const result=[];
  for(const g of groups.values()){
    const available=g.rows.filter(r=>!r.locked);
    if(!available.length)continue;
    g.rows.sort(sortDate);
    g.suggestion=inferSeries(available);
    g.processor=isProcessor(available[0].b);
    result.push(g);
  }
  return result.sort((a,b)=>Number(!!b.suggestion.cycle)-Number(!!a.suggestion.cycle)||
    b.rows.length-a.rows.length||sortDate(a.rows[0],b.rows[0]));
}

function purposeHint(b){
  const purpose=norm(b.purpose);
  if(/\b(kindergarten|kita|kindertagesstätte|kindertagesstaette)\b/.test(purpose))return 'Kindergarten';
  if(/\bgrundsteuer\b/.test(purpose))return 'Grundsteuer';
  if(/\bgrunderwerbs?steuer\b/.test(purpose))return 'Grunderwerbsteuer';
  return '';
}

// Surface recurring words only if they distinguish part of this exact-amount group.
export function purposeChoices(rows){
  const words=new Map();
  for(const {b,locked} of rows){
    if(locked)continue;
    const tokens=String(b.purpose||'').match(/\p{L}{4,35}/gu)||[];
    for(const word of new Set(tokens.map(norm))){
      if(!words.has(word))words.set(word,{text:tokens.find(t=>norm(t)===word),count:0});
      words.get(word).count++;
    }
  }
  const eligible=rows.filter(r=>!r.locked);
  return [...words.values()].filter(w=>w.count>=2&&w.count<eligible.length)
    .sort((a,b)=>b.count-a.count).slice(0,4);
}

export function inferSeries(rows){
  const items=rows.filter(r=>!r.locked).sort(sortDate).map(r=>r.b);
  if(!items.length)return {};
  const days=items.map(day).sort((a,b)=>a-b);
  const gaps=items.slice(1).map((b,i)=>month(items[i])-month(b));
  const cycle=gaps.length&&days.at(-1)-days[0]<=8&&Object.hasOwn(cycles,gaps[0])&&gaps.every(n=>n===gaps[0])?gaps[0]:0;
  const manual=unique(items.filter(b=>b.categoryManual).map(b=>b.category));
  const fixed=unique(items.filter(b=>b.fixedManual).map(b=>b.fixed));
  const text=unique(items.map(purposeHint));
  const assigned=unique(items.map(b=>b.category).filter(c=>c!=='Sonstiges'));
  const mixed=manual.length>1||fixed.length>1||text.length>1||manual.length&&text.length&&manual[0]!==text[0];
  const category=mixed?'':manual[0]||(text.length&&items.every(purposeHint)?text[0]:'')||(assigned.length===1?assigned[0]:'');
  return {category,cycle,day:days[Math.floor(days.length/2)],anchor:Number(items[0].date.slice(3,5)),
    learned:!!(manual.length||fixed.length),mixed:!!mixed,
    fixed:fixed.length===1?fixed[0]:cycle||items.every(b=>b.fixed==='Ja')?'Ja':'Möglich'};
}

// A linked contract already replaces its original plan. Never flag that pair as a duplicate.
export function activePlans(state){
  const contracts=state.contracts||[],linked=new Set(contracts.map(c=>c.linkedFixedIndex));
  const plans=[];
  (state.fixed||[]).forEach((f,index)=>{
    if(!linked.has(index)&&f.status!=='Nein')plans.push({...f,index,cycle:Number(Object.keys(cycles).find(n=>cycles[n]===f.rhythm))||0});
  });
  for(const c of contracts)if(c.status!=='ended')plans.push({...c,index:null,cycle:c.cycleMonths,monthly:c.amount/c.cycleMonths});
  return plans;
}
const planAmount=f=>cents(f.amount??(f.monthly*f.cycle));
const planNames=f=>unique([f.matchKeyword,f.provider,f.name].map(norm));
export function duplicatePlans(plans){
  const groups=new Map(),seen=new Set(),out=[];
  for(const [index,f] of plans.entries()){
    if(!f.cycle||!planAmount(f))continue;
    for(const name of planNames(f)){
      const key=JSON.stringify([name,f.cycle,planAmount(f)]);
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(index);
    }
  }
  for(const ids of groups.values()){
    if(ids.length<2||seen.has(ids.join(',')))continue;
    seen.add(ids.join(','));out.push(ids.map(i=>plans[i]));
  }
  return out;
}

export function relatedPlans(plans,g,category,cycle){
  const payee=norm(g.payee);
  return plans.filter(f=>{
    const sameName=planNames(f).some(n=>n===payee||n.length>=4&&payee.includes(n)||payee.length>=4&&n.includes(payee));
    const sameAmount=planAmount(f)===cents(g.amount)||(!f.cycle||f.cycle===cycle)&&Math.abs(cents(f.monthly*cycle)-cents(g.amount))<=Math.floor(cycle/2);
    return sameName&&(sameAmount||norm(f.category)===norm(category))||!f.provider&&!f.matchKeyword&&sameAmount&&norm(f.category)===norm(category);
  });
}

export function seriesRule(group,purpose,category,fixed){
  return {series:true,field:'payee',exact:true,keyword:group.payee,direction:'expense',amount:group.amount,
    purposeContains:purpose.trim(),category,fixed,kind:'expense'};
}

export function mergeRules(rules,rule){
  const same=r=>r.field==='payee'&&r.exact&&norm(r.keyword)===norm(rule.keyword)&&r.direction==='expense'&&cents(r.amount)===cents(rule.amount);
  const retained=rules.filter(r=>!same(r)||norm(r.purposeContains)!==norm(rule.purposeContains));
  // A more specific purpose must keep priority over a broader amount rule.
  const series=[rule,...retained.filter(same)].sort((a,b)=>norm(b.purposeContains).length-norm(a.purposeContains).length);
  return [...series,...retained.filter(r=>!same(r))];
}

// One operation covers history, future matching and the optional fixed plan.
export function applySeries(state,{rows,category,fixed,rule,plan,target}){
  const before={rules:state.rules,fixed:state.fixed,categories:state.categories};
  const updates=rows.filter(r=>!r.locked).map(({index})=>({index,patch:{
    category,categoryManual:true,categoryAuto:false,fixed,fixedManual:true,fixedAuto:false,flowType:'expense',reviewed:true
  }}));
  const revert=bookingEdit(state.bookings,updates);
  if(rule)state.rules=mergeRules(state.rules,rule);
  if(plan){
    state.fixed=[...state.fixed];
    if(target==='new')state.fixed.push(plan);
    else state.fixed[target]={...state.fixed[target],...plan};
  }
  if(!state.categories.includes(category))state.categories=[...state.categories,category];
  const after=JSON.stringify([state.rules,state.fixed]);
  return bookings=>{
    if(bookings!==state.bookings||JSON.stringify([state.rules,state.fixed])!==after||!revert(bookings))return false;
    Object.assign(state,before);
    return true;
  };
}
