import {cents} from './finance.mjs';
import {addDays} from './forecast.mjs';

export const kinds={cash:'Weiteres Guthaben',depot:'ETF & Depot',property:'Immobilie',other:'Sonstiger Wert',loan:'Kredit'};
export const emptyWealth=()=>({includeAccount:true,positions:[],history:[]});
const validDate=value=>typeof value==='string'&&/^[1-9]\d{3}-\d\d-\d\d$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const money=(value,max=1e13)=>Number.isSafeInteger(value)&&value>=0&&value<max;
const label=name=>name.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('de');

export function validateWealth(data){
  if(data===undefined)return null;
  if(!data||typeof data.includeAccount!=='boolean'||!Array.isArray(data.positions)||data.positions.length>250||
    !Array.isArray(data.history)||data.history.length>10000)return 'Ungültige Vermögensübersicht.';
  const ids=new Set(),names=new Set(['haushaltskonto']),dates=new Set();
  for(const p of data.positions){
    if(!p||typeof p.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(p.id)||ids.has(p.id)||
      typeof p.kind!=='string'||!Object.hasOwn(kinds,p.kind)||!validDate(p.date))return 'Bitte Position und Stichtag prüfen.';
    if(typeof p.name!=='string'||!p.name.trim()||p.name.length>80)return 'Bitte einen Namen mit bis zu 80 Zeichen eingeben.';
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
export function wealthReport(data,report){
  const {today,balance,current}=report;
  const accountIncluded=data.includeAccount&&!!balance&&Number.isFinite(current);
  const account=accountIncluded?cents(current):0;
  const groups={cash:Math.max(0,account),depot:0,property:0,other:0};
  let debtCents=Math.max(0,-account);
  // Only actual balances belong here. Transfers, savings targets and instalments
  // are already reflected in those balances.
  const positions=data.positions.filter(p=>p.date<=today);
  const staleBefore=addDays(today,-30);
  for(const p of positions){
    if(p.kind==='loan')debtCents+=p.valueCents;
    else groups[p.kind]+=p.valueCents;
  }
  const assetsCents=Object.values(groups).reduce((sum,n)=>sum+n,0);
  const point={date:today,assetsCents,debtCents,accountIncluded};
  const history=data.history.filter(h=>h.date<=today).sort((a,b)=>a.date.localeCompare(b.date));
  const earlier=history.filter(h=>h.date<today);
  const previous=earlier.at(-1);
  const hasValues=accountIncluded||positions.length>0;
  // Never connect totals measured with and without the household account.
  const series=hasValues?[...earlier,point]:history;
  const scope=series.at(-1)?.accountIncluded;
  const start=series.findLastIndex(h=>h.accountIncluded!==scope)+1;
  const trend=series.slice(Math.max(start,series.length-12));
  const warnings=[];
  if(data.includeAccount&&!accountIncluded)warnings.push('Kontostand fehlt. Das Haushaltskonto ist nicht eingerechnet.');
  if(accountIncluded&&balance.date<addDays(today,-3))warnings.push('Die Kontobasis ist älter als drei Tage. Bitte den Stand in der Planung prüfen.');
  const stale=positions.filter(p=>p.date<staleBefore).length;
  if(stale)warnings.push(stale===1?'Ein Wert ist älter als 30 Tage.':stale+' Werte sind älter als 30 Tage.');
  if(positions.length<data.positions.length)warnings.push('Positionen mit zukünftigem Stichtag sind noch nicht eingerechnet.');
  return {point,groups,account,hasValues,staleBefore,warnings,history,previous,trend,scopeChanged:start>0,
    difference:hasValues&&previous&&previous.accountIncluded===accountIncluded?net(point)-net(previous):null};
}
