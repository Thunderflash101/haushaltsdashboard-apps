import {berlinToday,bookingParts,monthKey} from './finance.mjs';
import {linked,fitsPlan,excludesPlan,targetKey} from './assignments.mjs';
import {contractHistories,contractFixedModels,contractTerm} from './contracts.mjs';

function expectedFixed(f,key){
  if(f.status==='Nein')return null;
  const lastDay=new Date(Date.UTC(Number(key.slice(0,4)),Number(key.slice(5)),0)).getUTCDate(),dueDate=key+'-'+String(Math.min(lastDay,Number(f.dueDay)||lastDay)).padStart(2,'0');if(f.startDate&&dueDate<f.startDate||f.untilDate&&dueDate>f.untilDate)return null;
  const month=Number(key.slice(5,7)),anchor=Number(f.anchorMonth);
  const cycle={'monatlich':1,'zweimonatlich':2,'vierteljährlich':3,'halbjährlich':6,'jährlich':12}[f.rhythm];
  if(!cycle)return null;
  if(cycle>1&&(!Number.isInteger(anchor)||anchor<1||anchor>12))return null;
  if(cycle>1&&(month-anchor+12)%cycle!==0)return null;
  return Math.round(Number(f.monthly||0)*cycle*100)/100;
}

function inferFixedTiming(f,bookings){
  const cycle={'monatlich':1,'zweimonatlich':2,'vierteljährlich':3,'halbjährlich':6,'jährlich':12}[f.rhythm];
  if(!cycle)return{dueDay:null,anchorMonth:null};
  const target=Math.round(Number(f.monthly||0)*cycle*100),hint=String(f.matchKeyword||'').trim().toLocaleLowerCase('de');
  const hits=bookings.filter(b=>linked(b)?fitsPlan(b,f):!excludesPlan(b,f)&&b.amount<0&&b.category===f.category&&Math.abs(Math.round(Math.abs(b.amount)*100)-target)<=Math.max(200,target*.05)
    &&(!hint||`${b.payee} ${b.purpose}`.toLocaleLowerCase('de').includes(hint)));
  const days=hits.map(b=>Number(b.date?.slice(0,2))).filter(n=>n>=1&&n<=31).sort((a,b)=>a-b);
  const months=[...new Set(hits.map(b=>Number(b.date?.slice(3,5))))].filter(n=>n>=1&&n<=12);
  const dueDay=days.length>=2?days[Math.floor(days.length/2)]:null;
  const anchorMonth=cycle>1&&months.length>=2&&months.every(m=>(m-months[0]+12)%cycle===0)?months[0]:null;
  return{dueDay,anchorMonth};
}

function debitParts(b,index){
  return bookingParts(b).map((part,i)=>({...b,index,partKey:index+':'+i,category:part.category,
    amount:-part.cents/100,cents:part.cents,fixed:part.fixed}));
}

// The history and the single-month overview use the same reconciliation.
function monthlyMatches(fixed,timing,debits,key){
  const candidates=[];
  fixed.forEach((f,index)=>{
    const expected=expectedFixed({...f,anchorMonth:f.anchorMonth||timing[index].anchorMonth},key);if(expected===null)return;
    const hint=String(f.matchKeyword||'').trim().toLocaleLowerCase('de');
    debits.forEach(b=>{
      if(excludesPlan(b,f)||!linked(b)&&f.matchMode==='manual')return;
      if(linked(b)){if(!fitsPlan(b,f))return;}else if(b.category!==f.category)return;
      if(!linked(b)&&hint&&!`${b.payee} ${b.purpose}`.toLocaleLowerCase('de').includes(hint))return;
      // The closest amount wins when several fixed items share a category.
      const diff=Math.abs(Math.abs(b.amount)-expected);
      candidates.push({index,bookingIndex:b.index,partKey:b.partKey,diff,direct:linked(b)});
    });
  });
  candidates.sort((a,b)=>Number(b.direct)-Number(a.direct)||a.diff-b.diff);
  const assigned=new Map(),used=new Set();
  for(const match of candidates)if(!assigned.has(match.index)&&!used.has(match.partKey)){
    assigned.set(match.index,match);used.add(match.partKey);
  }
  return {assigned,used};
}

export function planFixedMonth(fixed,bookings,key){
  let latest=0,complete=false;
  const debits=[];
  bookings.forEach((b,index)=>{
    const month=monthKey(b.date);
    if(month>key)complete=true;
    if(month!==key)return;
    latest=Math.max(latest,Number(b.date.slice(0,2))||0);
    debits.push(...debitParts(b,index));
  });
  const timing=fixed.map(f=>inferFixedTiming(f,bookings));
  const {assigned,used}=monthlyMatches(fixed,timing,debits,key);
  const rows=fixed.map((f,index)=>{
    const expected=expectedFixed({...f,anchorMonth:f.anchorMonth||timing[index].anchorMonth},key),assignment=assigned.get(index),bookingIndex=assignment?.bookingIndex;
    if(f.status==='Nein')return null;
    if(expected===null){const cycle={'vierteljährlich':3,'halbjährlich':6,'jährlich':12}[f.rhythm],anchor=Number(f.anchorMonth||timing[index].anchorMonth);return{f,index,expected:null,actual:null,bookingIndex:null,state:cycle&&anchor?'notdue':'unplanned'};}
    const actual=bookingIndex===undefined?null:Math.abs(Number(debits.find(b=>b.partKey===assignment.partKey).amount));
    const difference=actual===null?null:Math.round((actual-expected)*100)/100;
    const due=Number(f.dueDay||timing[index].dueDay);
    const state=actual!==null?(Math.abs(difference)<0.01?'paid':'changed'):
      due>=1&&due<=31&&(complete||latest>=due+2)?'missing':'open';
    return{f,index,expected,actual,dueDay:due||null,bookingIndex:bookingIndex??null,difference,state};
  }).filter(Boolean);
  return{rows,unassigned:debits.filter(b=>b.fixed!=='Nein'&&!used.has(b.partKey)),lastBookedDay:latest};
}

const norm=value=>String(value||'').trim().toLocaleLowerCase('de').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const cycles={monatlich:1,zweimonatlich:2,vierteljährlich:3,halbjährlich:6,jährlich:12};
const accountKey=value=>String(value||'').replace(/\s/g,'').toUpperCase();

// Hints only. A matching name is never a reason to change a plan or payment.
export function possiblePairs(state,today=berlinToday()){
  const contracts=state.contracts||[],replaced=new Set(contracts.map(c=>c.linkedFixedIndex));
  const pairs=[];
  state.fixed.forEach((f,index)=>{
    if(replaced.has(index)||f.status==='Nein')return;
    const name=norm(f.name),hint=norm(f.matchKeyword);
    for(const c of contracts){
      if(c.showInFixed===false||contractTerm(c,today).ended||c.startDate>today)continue;
      const title=norm(c.name),provider=norm(c.provider);
      const sameProvider=hint&&(hint===provider||hint===norm(c.matchKeyword));
      const sameTitle=name&&title&&(name===title||name.length>=5&&title.includes(name)||title.length>=5&&name.includes(title));
      const sameAmount=Math.abs(Number(f.monthly)*c.cycleMonths-c.amount)<=0.01*c.cycleMonths;
      const sameCycle=cycles[f.rhythm]===c.cycleMonths;
      if(sameTitle&&(sameProvider||sameCycle||f.category===c.category)||
        sameCycle&&sameProvider&&sameAmount&&f.category===c.category){
        pairs.push({fixed:'fixed:'+index,contract:c.id,name:f.name,contractName:c.name,monthly:f.monthly,amount:c.amount,cycle:c.cycleMonths});
      }
    }
  });
  return pairs;
}

export function fixedHistory(state,{today=berlinToday(),account=''}={}){
  const contracts=state.contracts||[],plans=new Map(),replaced=new Map(),months=new Map();
  const scope=accountKey(account);
  const bookings=[],indices=[];
  state.bookings.forEach((b,i)=>{
    if(scope&&b.account&&accountKey(b.account)!==scope)return;
    bookings.push(b);indices.push(i);
  });
  for(const c of contracts){
    if(c.showInFixed===false)continue;
    plans.set(c.id,{key:c.id,name:c.name,type:'Vertrag',category:c.category});
    if(Number.isInteger(c.linkedFixedIndex))replaced.set('fixed:'+c.linkedFixedIndex,c.id);
  }
  state.fixed.forEach((f,i)=>{
    const key='fixed:'+i;
    if(!replaced.has(key))plans.set(key,{key,name:f.name,type:'Fixkosten',category:f.category});
  });

  // Preserve the actual booking and split indices, even after account filtering.
  // Two equal debits on the same day may be distinct transactions.
  const matches=new Map();
  function add(partKey,planKey,reason){
    if(!plans.has(planKey))return;
    if(!matches.has(partKey))matches.set(partKey,new Map());
    const owners=matches.get(partKey);
    if(!owners.has(planKey))owners.set(planKey,reason);
  }
  bookings.forEach((b,index)=>{
    const key=monthKey(b.date);
    if(!key||b.amount>=0)return;
    if(!months.has(key))months.set(key,[]);
    months.get(key).push(...debitParts(b,index));
    if(linked(b)){
      const ref=targetKey(b);
      add(index+':0',replaced.get(ref)||ref,b.assignmentAuto?'Automatisch zugeordnet':'Direkt zugeordnet');
    }
  });
  const histories=contractHistories(contracts,bookings,today);
  for(const [id,history] of histories){
    for(const row of history.rows)add(row.index+':'+row.partIndex,id,'Vertragsabgleich');
  }
  const fixed=contractFixedModels(contracts,state.fixed,bookings,today)
    .map(f=>f.showInFixed===false?{...f,status:'Nein'}:f);
  const timing=fixed.map(f=>inferFixedTiming(f,bookings));
  const rows=[];
  for(const [month,debits] of months){
    const {assigned}=monthlyMatches(fixed,timing,debits,month);
    for(const [i,match] of assigned){
      if(!match.direct)add(match.partKey,targetKey(fixed[i]),'Monatsabgleich');
    }
    const byBooking=new Map();
    for(const part of debits){
      const owners=matches.get(part.partKey)||new Map();
      if(!owners.size&&(linked(part)||!part.assignmentPending&&part.fixed!=='Ja'&&part.fixed!=='Möglich'))continue;
      if(!byBooking.has(part.index))byBooking.set(part.index,{
        index:indices[part.index],booking:bookings[part.index],month,parts:[]
      });
      byBooking.get(part.index).parts.push({cents:part.cents,category:part.category,owners});
    }
    for(const row of byBooking.values())rows.push(row);
  }
  rows.sort((a,b)=>b.month.localeCompare(a.month)||Number(b.booking.date.slice(0,2))-Number(a.booking.date.slice(0,2))||a.index-b.index);
  return {plans,rows,pairs:possiblePairs(state,today)};
}

// Count each relevant split once, even when both the contract history and the
// monthly comparison reference the same payment.
export function selectHistory(history,{keys=[],month='',query='',unassigned=false}={}){
  const result=[],term=norm(query);
  let total=0;
  for(const row of history.rows){
    if(month&&month!==row.month)continue;
    const parts=row.parts.filter(p=>unassigned?!p.owners.size:!keys.length||keys.some(k=>p.owners.has(k)));
    if(!parts.length)continue;
    const b=row.booking,cents=parts.reduce((sum,p)=>sum+p.cents,0);
    if(term){
      const details=parts.flatMap(p=>[p.category,...[...p.owners.keys()].map(k=>history.plans.get(k).name)]);
      if(!norm([b.date,b.payee,b.purpose,b.note,(cents/100).toFixed(2),...details].join(' ')).includes(term))continue;
    }
    result.push({...row,parts,cents});
    total+=cents;
  }
  return {rows:result,total};
}
