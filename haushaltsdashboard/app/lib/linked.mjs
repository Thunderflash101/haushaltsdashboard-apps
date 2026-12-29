import {createHash} from 'node:crypto';
import {accountKey,convertTransactions} from './banking.mjs';
import {diagnostic} from './bank-diagnostics.mjs';
import {balanceSnapshot,bankSnapshot,isoDate} from '../public/forecast.mjs';

export const mask=a=>a.account_id?.iban?'•••• '+accountKey(a).slice(-4):'ohne IBAN';
export const eligible=a=>a.uid&&(a.currency||'EUR')==='EUR'&&!!accountKey(a);
export const ownIbans=v=>new Set([v.connection.expectedAccount,...v.additional.filter(x=>x.account.account_id?.iban).map(x=>accountKey(x.account))]);
// These types describe different things (holds, value dates, opening balances,
// projections). Keep the original type, and never sum them together.
const labels=new Map([
  ['ITAV','Verfügbar'],['CLAV','Verfügbar zum Tagesabschluss'],
  ['XPCD','Erwarteter Saldo'],['VALU','Wertstellungssaldo'],
  ['INFO','Informationssaldo'],['OTHR','Sonstiger Saldo'],
  ['PRCD','Vorheriger Schlussstand'],['OPBD','Gebuchter Anfangsstand'],
  ['OPAV','Verfügbar zu Tagesbeginn'],['FWAV','Künftig verfügbar']
]);
function additionalBalances(rows,at,today){
  const latest=new Map(),types=new Set();
  for(const row of rows){
    const type=row?.balance_type;
    if(['ITBD','CLBD'].includes(type))continue;
    const known=labels.has(type);
    const code=known?type:'UNBEKANNT';
    types.add(code);
    if(typeof type!=='string'||!type)continue;
    const item=balanceSnapshot([row],at,[type]);
    if(!item||item.date>today||latest.get(code)?.date>=item.date)continue;
    // Do not store upstream account names, labels or arbitrary type strings.
    latest.set(code,{type:code,label:labels.get(type)||'Nicht zugeordneter Saldo',
      amount:item.amount,date:item.date,inferredDate:item.inferredDate});
  }
  const priority=[...labels.keys(),'UNBEKANNT'];
  const values=[...latest.values()].sort((a,b)=>b.date.localeCompare(a.date)||
    priority.indexOf(a.type)-priority.indexOf(b.type));
  return {values,types:[...types].filter(type=>!latest.has(type))};
}
// Trade Republic reports the clearing account as OTHR. This is a cash
// fallback for that provider only, never a generic interpretation of OTHR.
// Also runs on existing 0.24.1 reports, which already hold EUR-only values.
export function applyTradeCash(name,link,now){
  const report=link.report;
  if(!/^trade republic(?: bank(?: gmbh)?)?$/i.test(name?.trim()||'')||
    !link.oldBalance||!Array.isArray(report?.values)||!Number.isFinite(Date.parse(report.at)))return;
  const cash=report.values.find(b=>b.type==='OTHR');
  if(!cash||!Number.isFinite(cash.amount)||!cash.date)return;
  const row={balance_type:'OTHR',reference_date:cash.date,balance_amount:{amount:cash.amount,currency:'EUR'}};
  const snapshot=balanceSnapshot([row],report.at,['OTHR']);
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(now));
  if(!snapshot||snapshot.date>today||link.balance?.date>snapshot.date)return;
  link.balance={...snapshot,inferredDate:!!cash.inferredDate};
  link.oldBalance=false;
  report.values=report.values.filter(b=>b.type!=='OTHR');
  delete report.balance;
  if(link.result)link.result.balanceUpdated=true;
}
function displayBalances(report){
  if(report?.values)return report.values;
  // 0.24.0 recorded only the available balance.
  const b=report?.available;
  return b&&labels.has(b.type)?[{type:b.type,label:labels.get(b.type),amount:b.amount,date:b.date,inferredDate:b.inferredDate}]:[];
}
export function invalidSession(link){
  return [link.report?.balance,link.report?.transactions].some(issue=>
    ['EXPIRED_SESSION','CLOSED_SESSION','REVOKED_SESSION','SESSION_DOES_NOT_EXIST'].includes(issue?.code));
}
export function summary(v,now,withDiagnostics=false){
  return v.additional.map(x=>({
    id:x.id,name:x.name,mask:mask(x.account),balance:x.balance??null,included:x.included,
    lastSync:x.lastSync||null,failed:!!x.error,oldBalance:!!x.oldBalance,count:x.rows.length,
    ...(withDiagnostics&&x.report?{report:x.report}:{}),
    indications:displayBalances(x.report),
    validUntil:x.validUntil,expired:Date.parse(x.validUntil)<=now||invalidSession(x)
  }));
}
export function choices(v){
  const stage=v.staged;
  if(!stage)return null;
  const existing=v.additional.find(x=>x.id===stage.renew);
  const household=v.session?.accounts?.find(a=>accountKey(a)===v.connection.expectedAccount);
  const same=(a,b)=>b&&(accountKey(a)===accountKey(b)||a.identification_hash&&a.identification_hash===b.identification_hash);
  const accounts=stage.accounts.filter(a=>eligible(a)&&accountKey(a)!==v.connection.expectedAccount&&!same(a,household)&&
    (stage.renew?existing&&accountKey(existing.account)===accountKey(a):!v.additional.some(x=>same(a,x.account))));
  return {id:stage.id,name:stage.name,renew:!!stage.renew,accounts:accounts.map(a=>({uid:a.uid,mask:mask(a),name:a.name||a.details||'EUR-Konto'}))};
}
function label(b){
  if(b.flowType==='transfer')return 'Umbuchung';
  const text=b.payee+' '+b.purpose;
  if(b.amount>0&&!/steuer|tax|storno|reversal/i.test(text)){
    if(/\b(dividenden?|dividend|ausschüttung|ertragsgutschrift)\b/i.test(text))return 'Dividende';
    if(/\b(zins(en|gutschrift)?|habenzinsen|interest)\b/i.test(text))return 'Zinsen';
  }
  return 'Umsatz';
}
async function transactions(client,link,v,from,until){
  const {account}=link;
  const incoming=await client.transactions(account.uid,from,until);
  const {converted,stats}=convertTransactions(incoming,account,ownIbans(v));
  const unique=new Map(link.rows.map(row=>[row.id,row]));
  for(const b of converted){
    const id=createHash('sha256').update(b.bankId).digest('hex');
    unique.set(id,{id,date:isoDate(b),amount:b.amount,payee:b.payee,purpose:b.purpose,kind:label(b)});
  }
  const rows=[...unique.values()].sort((a,b)=>b.date.localeCompare(a.date));
  return {rows,stats:{...stats,added:rows.length-link.rows.length}};
}

// A payment account may expose its booked balance even if transactions are
// unavailable. Only a complete transaction import advances its date cursor.
export async function collect(client,link,v,now){
  const at=new Date(now).toISOString();
  const {account:{uid},lastSync}=link;
  const from=new Date(lastSync?Date.parse(lastSync)-14*86400000:now-v.settings.historyDays*86400000).toISOString().slice(0,10);
  const until=new Date(now).toISOString().slice(0,10);
  const [balance,ledger]=await Promise.allSettled([
    client.request('/accounts/'+encodeURIComponent(uid)+'/balances'),
    transactions(client,link,v,from,until)
  ]);
  const balances=balance.value?.balances;
  const snapshot=bankSnapshot({session:true,selectedAccounts:[uid],balances:[{uid,balances}],lastSync:at});
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(now));
  const current=snapshot&&snapshot.date<=today&&(!link.balance||snapshot.date>=link.balance.date);
  const report={at,from,until};
  if(balance.status==='rejected')report.balance=diagnostic(balance.reason);
  else if(!current){
    if(Array.isArray(balances))Object.assign(report,additionalBalances(balances,at,today));
    const booked=Array.isArray(balances)&&balances.some(b=>['CLBD','ITBD'].includes(b?.balance_type));
    report.balance={reason:
      !Array.isArray(balances)?'Die Saldoantwort hat ein unerwartetes Format.':
      !balances.length?'Die Bank hat keine Salden geliefert.':
      snapshot?.date>today?'Der Saldo ist auf einen zukünftigen Tag datiert.':
      snapshot?'Der gelieferte Saldo ist älter als der gespeicherte Stand.':
      booked?'Der gebuchte Saldo hat keinen gültigen Eurobetrag oder kein gültiges Datum.':
      report.values.length?'Die Bank meldet andere Saldoarten. Nur ein gebuchter Saldo zählt zum Vermögen.':
      'Kein auswertbarer Euro-Saldo. Bitte Währung, Betrag und Stichtag prüfen.'};
  }
  const updated=ledger.status==='fulfilled';
  const stats=updated?ledger.value.stats:{added:0,pending:0,foreign:0};
  if(updated)report.stats=stats;
  else report.transactions=diagnostic(ledger.reason);
  const update={
    report,
    ...(updated?{rows:ledger.value.rows,lastSync:at}:{}),
    error:updated?null:'Umsätze konnten nicht aktualisiert werden.',
    balance:current?snapshot:link.balance||null,oldBalance:!current,
    result:{...stats,balanceUpdated:!!current,transactionsUpdated:updated}
  };
  applyTradeCash(link.name,update,now);
  return update;
}
