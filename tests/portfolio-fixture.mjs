import {generateKeyPairSync} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';
import {writeJson} from '../haushaltsdashboard/app/lib/storage.mjs';

export const primary='DE89370400440532013000';
export const tr='Trade Republic',cb='Consorsbank';
export const account=(uid,iban)=>({uid,currency:'EUR',account_id:{iban}});
export const tx=(ref,amount,text,iban)=>({status:'BOOK',booking_date:'2026-11-17',entry_reference:ref,
  transaction_amount:{currency:'EUR',amount:String(Math.abs(amount))},credit_debit_indicator:amount<0?'DBIT':'CRDT',
  remittance_information:text?[text]:[],[amount<0?'creditor_account':'debtor_account']:{iban}});
const keys=generateKeyPairSync('rsa',{modulusLength:2048});
export async function example(){
  const dataDir=mkdtempSync(path.join(tmpdir(),'ha-portfolio-'));
  const mock={clock:Date.parse('2026-11-18T12:00:00Z'),requests:[],deleted:[],currency:'EUR',next:0,version:0};
  const home=account('home',primary);
  const links={home:[home],[tr]:[account('tr','TEST-TR-8812'),home],[cb]:[account('cb','TEST-CB-2345')]};
  writeJson(path.join(dataDir,'private.json'),{
    connection:{applicationId:'00000000-0000-4000-8000-000000000001',redirectUrl:'https://ha.example.org/api/webhook/test-hook-0123456789',expectedAccount:primary},
    pem:keys.privateKey.export({format:'pem',type:'pkcs8'}).toString(),keyVerified:true,bridgeConfirmed:true,
    bridgeSecret:'test-only',migrationConfirmed:true,settings:{autoSync:true,intervalHours:12,historyDays:90},
    session:{session_id:'private-home',accounts:[home]},selectedAccounts:['home'],allowedUsers:['member'],owner:'owner'
  });
  const fetcher=async(url,opts)=>{
    const u=new URL(url),p=u.pathname,reply=Response.json;
    mock.requests.push({url,opts});
    if(u.hostname==='query1.finance.yahoo.com')return reply({chart:{result:[{
      meta:{symbol:'EUNL.DE',currency:mock.currency,regularMarketTime:mock.clock/1000,regularMarketPrice:120+mock.version},
      timestamp:[Date.parse('2026-10-30')/1000,mock.clock/1000],indicators:{quote:[{close:[100,120]}]}
    }]}});
    if(p==='/aspsps')return reply({aspsps:[tr,cb,'home'].map(name=>({name,country:'DE',psu_types:['personal'],maximum_consent_validity:86400*90}))});
    if(p==='/auth'){
      mock.auth=JSON.parse(opts.body);
      return reply({url:'https://auth.enablebanking.com/test'});
    }
    if(p==='/sessions')return reply({session_id:'private-'+ ++mock.next,accounts:links[mock.auth.aspsp.name]});
    if(opts.method==='DELETE'){mock.deleted.push(p);return new Response(null,{status:204});}
    const id=p.split('/')[2];
    if(p.startsWith('/sessions/')&&mock.access)return reply({status:'AUTHORIZED',access:mock.access});
    if(mock.expired===id&&p.startsWith('/accounts/'))return reply({error:'EXPIRED_SESSION'},{status:401});
    if(p.endsWith('/transactions')){
      if(mock.denied===id)return reply({error:'ACCESS_DENIED'},{status:403});
      if(mock.fail===id)return reply({error:'ASPSP_TIMEOUT'},{status:503});
      return reply({transactions:id==='home'?[tx('one',-50,'','TEST-TR-8812')]:id==='tr'?
        [tx('one',50,'',primary),tx('two',50),tx('three',4.2,'Zinsgutschrift'),tx('four',7.23,'Dividende')]:[tx('one',-25,'Sparplan')]});
    }
    if(p.endsWith('/balances'))return reply({balances:mock.missing?[]:[
      {balance_type:mock.balanceType||'CLBD',reference_date:mock.balanceDate,balance_amount:{currency:'EUR',amount:mock.amount?.[id]??(id==='tr'?'850.25':id==='cb'?'120.00':'1500.00')}}
    ]});
    throw Error('Unexpected request');
  };
  const start=()=>createApp({dataDir,fetcher,allowedIngress:['127.0.0.1'],now:()=>mock.clock});
  const app=start();
  await new Promise(resolve=>app.ingress.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+app.ingress.address().port;
  const req=(route,data,user='owner')=>fetch(origin+'/api/'+route,{headers:{'X-Remote-User-Id':user,'Content-Type':'application/json','X-Haushalt-Request':'1'},...(data?{method:'POST',body:JSON.stringify(data)}:{})});
  const get=async route=>(await req(route)).json();
  const callback=()=>app.callback({code:'test',state:mock.auth.state});
  const stage=async(name,renew)=>{
    await req('auth',{extra:true,name,renew});await callback();return (await get('status')).staged;
  };
  const link=async(name,renew)=>{
    const {id,accounts}=await stage(name,renew);
    const res=await req('additional',{id,uid:accounts[0].uid,action:'select',share:true,include:true});
    if(!res.ok)throw Error(await res.text());
    return renew||id;
  };
  return {app,start,origin,mock,req,get,callback,link,stage,close:()=>{app.stop();rmSync(dataDir,{recursive:true,force:true});}};
}
