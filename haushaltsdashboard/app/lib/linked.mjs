import {createHash} from 'node:crypto';
import {accountKey,convertTransactions} from './banking.mjs';
import {bankSnapshot,isoDate} from '../public/forecast.mjs';

export const mask=a=>a.account_id?.iban?'•••• '+accountKey(a).slice(-4):'ohne IBAN';
export const eligible=a=>a.uid&&(a.currency||'EUR')==='EUR'&&!!accountKey(a);
export const ownIbans=v=>new Set([v.connection.expectedAccount,...v.additional.filter(x=>x.account.account_id?.iban).map(x=>accountKey(x.account))]);
export function summary(v,now){
  return v.additional.map(x=>({
    id:x.id,name:x.name,mask:mask(x.account),balance:x.balance??null,included:x.included,
    lastSync:x.lastSync||null,failed:!!x.error,oldBalance:!!x.oldBalance,count:x.rows.length,
    validUntil:x.validUntil,expired:Date.parse(x.validUntil)<=now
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
async function transactions(client,link,v,now){
  const {account,lastSync}=link;
  const from=new Date(lastSync?Date.parse(lastSync)-14*86400000:now-v.settings.historyDays*86400000).toISOString().slice(0,10);
  const until=new Date(now).toISOString().slice(0,10);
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
  const uid=link.account.uid;
  const [balance,ledger]=await Promise.allSettled([
    client.request('/accounts/'+encodeURIComponent(uid)+'/balances').then(({balances})=>
      bankSnapshot({session:true,selectedAccounts:[uid],balances:[{uid,balances}],lastSync:at})),
    transactions(client,link,v,now)
  ]);
  const snapshot=balance.status==='fulfilled'?balance.value:null;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date(now));
  const current=snapshot&&snapshot.date<=today&&(!link.balance||snapshot.date>=link.balance.date);
  const updated=ledger.status==='fulfilled';
  const stats=updated?ledger.value.stats:{added:0,pending:0,foreign:0};
  return {
    ...(updated?{rows:ledger.value.rows,lastSync:at}:{}),
    error:updated?null:'Umsätze konnten nicht aktualisiert werden.',
    balance:current?snapshot:link.balance||null,oldBalance:!current,
    result:{...stats,balanceUpdated:!!current,transactionsUpdated:updated}
  };
}
