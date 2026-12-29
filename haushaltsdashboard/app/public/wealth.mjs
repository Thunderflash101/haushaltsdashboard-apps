import {cents} from './finance.mjs';
import {addDays} from './forecast.mjs';

export const kinds={cash:'Weiteres Guthaben',depot:'ETF & Depot',property:'Immobilie',other:'Sonstiger Wert',loan:'Kredit'};
export const emptyWealth=()=>({includeAccount:true,positions:[],history:[]});
const validDate=value=>typeof value==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const money=(value,max=1e13)=>Number.isSafeInteger(value)&&value>=0&&value<max;
const label=name=>name.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('de');

export function valued(p,quotes,today){
  if(!p.symbol||p.date>today)return p;
  const q=quotes.find(item=>item.symbol===p.symbol);
  const value=q&&Math.round(q.price*p.units*100);
  if(!q||!money(value)||q.date>today||q.date<addDays(today,-10))return {...p,fallback:true};
  const monthly=q.previous&&q.month===today.slice(0,7)?(q.price/q.previous-1)*100:null;
  return {...p,valueCents:value,date:q.date,quote:q,monthly};
}

export function validateWealth(data){
  if(data===undefined)return null;
  if(!data||typeof data.includeAccount!=='boolean'||!Array.isArray(data.positions)||data.positions.length>250||
    !Array.isArray(data.history)||data.history.length>10000)return 'Ungültige Vermögensübersicht.';
  const ids=new Set(),names=new Set(['haushaltskonto']),dates=new Set();
  for(const p of data.positions){
    if(!p||typeof p.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(p.id)||ids.has(p.id)||
      typeof p.kind!=='string'||!Object.hasOwn(kinds,p.kind)||!validDate(p.date))return 'Bitte Position und Stichtag prüfen.';
    if(typeof p.name!=='string'||!p.name.trim()||p.name.length>80)return 'Bitte einen Namen mit bis zu 80 Zeichen eingeben.';
    if(p.broker!==undefined&&(p.kind!=='depot'||!['Trade Republic','Consorsbank','Sonstiges'].includes(p.broker)))return 'Bitte eine Depotbank auswählen.';
    if((p.symbol!==undefined||p.units!==undefined)&&(p.kind!=='depot'||typeof p.symbol!=='string'||
      !/^[A-Z0-9]{1,12}\.[A-Z]{1,2}$/.test(p.symbol)||typeof p.units!=='number'||!(p.units>0&&p.units<=1e7)||
      Math.abs(p.units*1e6-Math.round(p.units*1e6))>0.001))return 'Bitte Börsenkürzel und Stückzahl mit bis zu sechs Nachkommastellen prüfen.';
    if(names.has(label(p.name)))return 'Diesen Namen gibt es bereits. Bitte die vorhandene Position bearbeiten oder einen anderen Namen wählen.';
    if(!money(p.valueCents))return 'Bitte einen positiven Betrag oder 0 mit höchstens zwei Nachkommastellen eintragen.';
    if(p.basisCents!=null&&(!['loan','depot'].includes(p.kind)||!money(p.basisCents)||!p.basisCents))
      return 'Bitte einen gültigen Vergleichsbetrag eintragen oder das Feld freilassen.';
    if(p.kind==='loan'&&p.basisCents!=null&&p.valueCents>p.basisCents)return 'Die Restschuld übersteigt den ursprünglichen Kreditbetrag. Bitte prüfen oder den Vergleichsbetrag weglassen.';
    ids.add(p.id);names.add(label(p.name));
  }
  for(const h of data.history){
    if(!h||!validDate(h.date)||dates.has(h.date)||!money(h.assetsCents,4e15)||!money(h.debtCents,4e15)||
      typeof h.accountIncluded!=='boolean')return 'Ungültiger oder doppelter Vermögensstand.';
    if(h.linked!==undefined&&(typeof h.linked!=='string'||!/^([a-f0-9]{24},){0,19}[a-f0-9]{24}$/.test(h.linked)))return 'Ungültige Kontoauswahl.';
    dates.add(h.date);
  }
  return null;
}

export function parseEuros(input){
  const text=input.trim();
  if(!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(text)&&!/^\d+\.\d{1,2}$/.test(text))return NaN;
  return cents(text.includes(',')||/\.\d{3}$/.test(text)?text.replaceAll('.','').replace(',','.'):text);
}

export const net=point=>point.assetsCents-point.debtCents;
export function wealthReport(data,report,{accounts=[],quotes=[]}={}){
  const {today,balance,current}=report;
  const accountIncluded=data.includeAccount&&!!balance&&Number.isFinite(current);
  const account=accountIncluded?cents(current):0;
  const groups={cash:Math.max(0,account),depot:0,property:0,other:0};
  let debtCents=Math.max(0,-account);
  // Only actual balances belong here. Transfers, savings targets and instalments
  // are already reflected in those balances.
  const warnings=[];
  const linked=[];
  for(const a of accounts){
    if(!a.included)continue;
    if(!a.balance||a.balance.date>today){warnings.push(a.name+' ohne gültigen Saldo ist nicht eingerechnet.');continue;}
    const amount=cents(a.balance.amount);
    groups.cash+=Math.max(0,amount);debtCents+=Math.max(0,-amount);
    linked.push(a.id);
    if(a.failed||a.expired||a.oldBalance||a.balance.date<addDays(today,-3))warnings.push(a.name+' verwendet einen älteren Saldo.');
  }
  const holdings=data.positions.map(p=>valued(p,quotes,today));
  const positions=holdings.filter(p=>p.date<=today);
  if(positions.some(p=>p.fallback))warnings.push('Kurs fehlt oder ist veraltet. Der manuelle Ersatzwert gilt.');
  if(positions.some(p=>p.quote?.failed))warnings.push('Kursabruf fehlgeschlagen. Der letzte verfügbare Kurs gilt.');
  const staleBefore=addDays(today,-30);
  for(const p of positions){
    if(p.kind==='loan')debtCents+=p.valueCents;
    else groups[p.kind]+=p.valueCents;
  }
  const assetsCents=Object.values(groups).reduce((sum,n)=>sum+n,0);
  const point={date:today,assetsCents,debtCents,accountIncluded};
  if(linked.length)point.linked=linked.sort().join(',');
  const history=data.history.filter(h=>h.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
  const earlier=history.filter(h=>h.date<today);
  const previous=earlier.at(-1);
  const hasValues=accountIncluded||positions.length>0||linked.length>0;
  // Never connect totals measured with and without the household account.
  const series=hasValues?[...earlier,point]:history;
  const scope=series.at(-1);
  const comparable=(a,b)=>a.accountIncluded===b.accountIncluded&&a.linked===b.linked;
  const start=series.findLastIndex(h=>!comparable(h,scope))+1;
  const trend=series.slice(Math.max(start,series.length-12));
  if(data.includeAccount&&!accountIncluded)warnings.push('Kontostand fehlt. Das Haushaltskonto ist nicht eingerechnet.');
  if(accountIncluded&&balance.date<addDays(today,-3))warnings.push('Die Kontobasis ist älter als drei Tage. Bitte den Stand in der Planung prüfen.');
  const stale=positions.filter(p=>p.date<staleBefore).length;
  if(stale)warnings.push(stale===1?'Ein Wert ist älter als 30 Tage.':stale+' Werte sind älter als 30 Tage.');
  if(positions.length<data.positions.length)warnings.push('Positionen mit zukünftigem Stichtag sind noch nicht eingerechnet.');
  return {point,groups,holdings,account,hasValues,staleBefore,warnings,history,previous,trend,scopeChanged:start>0,
    difference:hasValues&&previous&&comparable(previous,point)?net(point)-net(previous):null};
}
