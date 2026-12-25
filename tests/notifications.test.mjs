import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {createApp} from '../haushaltsdashboard/app/server.mjs';
import {digest,notifications} from '../haushaltsdashboard/app/lib/notifications.mjs';

const device='mobile_app_pixel';
const config={enabled:true,device,time:'18:00',level:1,topics:['budget','price']};
const endpoint='http://supervisor/core/api/services';
const sample=()=>({bookings:[],fixed:[],joern:null,bettina:null,incomes:{},budgets:{}});
function fixture(){
  const env={vault:{},state:sample(),calls:[],timestamp:Date.parse('2026-03-28T17:00:00Z'),devices:{[device]:{},notify:{},send_message:{},'mobile_app_../test':{}}};
  env.options={vault:env.vault,persist:()=>{},getState:()=>env.state,now:()=>env.timestamp,token:'fake',
    fetcher:async(url,options)=>{
      env.calls.push({url,...options});
      if(options.method==='POST')return env.deliver?env.deliver():Response.json([]);
      return Response.json([{domain:'light',services:{mobile_app_wrong:{}}},{domain:'notify',services:env.devices}]);
    }};
  env.posted=()=>env.calls.filter(c=>c.method==='POST');
  env.push=notifications(env.options);
  return env;
}

test('disabled by default, discovers only Companion App actions and limits manual tests',async()=>{
  const {push,calls,posted}=fixture();
  await push.tick();
  assert.equal(calls.length,0);
  assert.deepEqual(await push.run('devices'),{devices:[device]});
  await push.run('test',{device,message:'private',title:'private'});
  await assert.rejects(push.run('test',{device}),{httpStatus:429});
  assert.equal(posted().length,1);
  assert.equal(posted()[0].url,endpoint+'/notify/'+device);
  assert.doesNotMatch(posted()[0].body,/private/);
  assert.equal(push.status().settings.enabled,false);
  for(const call of calls){
    assert.equal(call.headers.Authorization,'Bearer fake');
    assert.equal(call.redirect,'error');
    assert.ok(call.signal instanceof AbortSignal);
  }
});

test('rejects invalid time, priority, topics, non-mobile and unknown targets without enabling push',async()=>{
  const {push,posted}=fixture();
  for(const changes of [{time:'24:00'},{time:'18:99'},{topics:[]},{level:-1},{topics:['other']},{device:'notify'},
    {device:'mobile_app_unknown'},{device:'mobile_app_../test'},{enabled:1}])
    await assert.rejects(push.run('save',{...config,...changes}),{httpStatus:400});
  await assert.rejects(push.run('test',{device:'mobile_app_unknown'}),{httpStatus:400});
  assert.equal(push.status().settings.enabled,false);
  assert.equal(posted().length,0);
});

test('uses the dashboard price check and keeps names, amounts, error text and device data private',async()=>{
  const {state,vault,push,posted}=fixture();
  state.bookings=[20,20,25,25].map((n,i)=>({
    date:['01.12.2025','01.01.2026','01.02.2026','01.03.2026'][i],
    payee:'Geheimer Anbieter',purpose:'private',amount:-n,category:'Mobilfunk',fixed:'Ja'
  }));
  vault.lastError='private';
  await push.run('save',{...config,topics:['price']});
  await push.tick();
  assert.equal(posted().length,1);
  assert.deepEqual(JSON.parse(posted()[0].body),{title:'Haushaltsdashboard',message:'1 offener Hinweis · Öffne die Hinweiszentrale.'});
  assert.doesNotMatch(JSON.stringify(vault.push),/Geheimer|private|Mobilfunk/);
  assert.equal(push.status().result,'sent');
});

test('topic and priority filters match the notice center',()=>{
  const now=Date.parse('2026-03-28T17:00:00Z');
  const count=(level,topics,vault={})=>digest(sample(),vault,{level,topics},'2026-03-28',now).length;
  assert.equal(count(0,['bank'],{lastError:'error'}),1);
  assert.equal(count(1,['bank']),0);
  assert.equal(count(2,['bank']),1);
  assert.equal(count(1,['budget']),1);
  assert.equal(count(0,['budget']),0);
  assert.equal(count(2,['contract','booking']),0);
});

test('Berlin schedule, no duplicate after restart, resolution and recurrence, independent of automatic bank sync',async t=>{
  const env=fixture();
  const dataDir=mkdtempSync(path.join(tmpdir(),'push-test-'));
  const start=()=>createApp({dataDir,supervisorToken:'fake',now:env.options.now,fetcher:env.options.fetcher,allowedIngress:['127.0.0.1']});
  let app=start();
  t.after(()=>{app.stop();rmSync(dataDir,{recursive:true,force:true});});
  await new Promise(resolve=>app.ingress.listen(0,'127.0.0.1',resolve));
  const req=(route,data,header=true)=>fetch('http://127.0.0.1:'+app.ingress.address().port+'/api/'+route,{
    headers:{'X-Remote-User-Id':'owner','Content-Type':'application/json',...(header?{'X-Haushalt-Request':'1'}:{})},
    ...(data?{method:'POST',body:JSON.stringify(data)}:{})
  });
  assert.equal((await req('notifications/test',{device},false)).status,403);
  assert.equal((await req('notifications',config)).status,200);
  assert.doesNotMatch(await (await req('dashboard')).text(),/mobile_app|fake/);
  env.timestamp-=60000;
  await app.tick();
  assert.equal(env.posted().length,0);
  env.timestamp+=60000;
  await Promise.all([app.tick(),app.tick()]);
  assert.equal(env.posted().length,1);
  const privateData=()=>readFileSync(path.join(dataDir,'private.json'),'utf8');
  assert.doesNotMatch(privateData(),/fake/);
  app.stop();
  app=start();
  await app.tick();
  assert.equal(env.posted().length,1);
  env.timestamp+=23*3600000;
  await app.tick();
  assert.equal(JSON.parse(privateData()).push.result,'unchanged');
  assert.equal(env.posted().length,1);
});

test('only new or changed notices trigger a digest, and resolved issues can recur',async()=>{
  const env=fixture();
  const {push,posted,vault}=env;
  await push.run('save',{...config,topics:['bank','budget']});
  const day=async n=>{env.timestamp=Date.parse('2026-04-0'+n+'T16:00:00Z');await push.tick();};
  await day(1);
  vault.lastError='error';
  await day(2);
  assert.match(posted()[1].body,/2 offene Hinweise/);
  delete vault.lastError;
  await day(3);
  assert.equal(posted().length,2);
  vault.lastError='error';
  await day(4);
  assert.equal(posted().length,3);
  env.devices={};
  await push.run('save',{enabled:false});
  await day(5);
  assert.equal(posted().length,3);
});

test('spring gap, repeated autumn hour and missed delivery window',async()=>{
  const env=fixture();
  await env.push.run('save',{...config,time:'02:15'});
  for(const [stamp,expected] of [['2026-03-29T01:00Z',1],['2026-03-30T06:00Z',1],
    ['2026-10-25T00:15Z',2],['2026-10-25T01:15Z',2]]){
    env.timestamp=Date.parse(stamp);
    env.vault.push.seen=[];
    await env.push.tick();
    assert.equal(env.posted().length,expected);
  }
});

test('disappearing phone, missing token and transport errors never broadcast or leak a response',async()=>{
  const env=fixture();
  await assert.rejects(notifications({...env.options,token:''}).run('devices'),{httpStatus:503});
  await env.push.run('save',config);
  env.devices={notify:{}};
  await assert.rejects(env.push.tick(),{httpStatus:400});
  assert.equal(env.posted().length,0);
  assert.equal(env.push.status().result,'failed');
  env.timestamp+=23*3600000;
  env.devices={[device]:{}};
  env.deliver=()=>new Response('private response',{status:500});
  await assert.rejects(env.push.tick(),error=>error.httpStatus===502&&!error.message.includes('private'));
  await env.push.tick();
  assert.equal(env.posted().length,1);
  assert.equal(env.push.status().lastSent,null);
  env.timestamp+=86400000;
  env.deliver=null;
  await env.push.tick();
  assert.equal(env.push.status().result,'sent');
});

test('a failed settings write cannot start automatic deliveries',async()=>{
  const env=fixture();
  const push=notifications({...env.options,persist:()=>{throw Error('storage');}});
  await assert.rejects(push.run('save',config),/storage/);
  assert.equal(push.status().settings.enabled,false);
  await push.tick();
  assert.equal(env.posted().length,0);
});

test('empty results and unchanged alerts do not contact Home Assistant',async()=>{
  const env=fixture();
  await env.push.run('save',{...config,topics:['contract']});
  env.calls.length=0;
  await env.push.tick();
  assert.equal(env.push.status().result,'empty');
  assert.equal(env.calls.length,0);
  assert.equal(env.push.status().lastSent,null);
});
