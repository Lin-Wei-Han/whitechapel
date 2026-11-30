const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
let now=0,storage={},modes={},created=[],timers=new Set(),next=0;
class FakeAudio{constructor(){this.paused=true;this.loop=false;this.volume=1;this.muted=false;this.currentTime=0;this.duration=120;this.buffered={length:0};this.sourceWrites=0;created.push(this)}get src(){return this.sourceUrl??''}set src(value){this.sourceUrl=value;this.sourceWrites++}canPlayType(){return 'probably'}play(){const m=modes[this.src]||'ok';if(m==='block')return Promise.reject(Object.assign(new Error('blocked'),{name:'NotAllowedError'}));if(m==='fail')return Promise.reject(new Error('bad media'));if(m==='pending')return new Promise(r=>{this.resolve=()=>{this.paused=false;r()}});this.paused=false;return Promise.resolve()}pause(){this.paused=true}removeAttribute(){this.src=''}load(){} }
const ctx={Audio:FakeAudio,URL,location:{protocol:'file:'},document:{baseURI:'file:///game/index.html',querySelectorAll:()=>[]},localStorage:{getItem:k=>storage[k],setItem:(k,v)=>storage[k]=v},performance:{now:()=>now},setInterval:()=>++next,clearInterval:()=>{},setTimeout:()=>++next,clearTimeout:()=>{},console};vm.createContext(ctx);vm.runInContext(fs.readFileSync(require('path').join(__dirname,'..','Whitechapel_v8_2.html'),'utf8').split('// v8.2: public-state-only BGM, independent of game state and event SFX.')[1].split('let bgmLobby=true;')[0]+'\n globalThis.Manager=BGMManager;globalThis.stateFn=bgmPublicState;',ctx);const M=ctx.Manager, state=ctx.stateFn;const flush=async()=>{for(let i=0;i<6;i++)await Promise.resolve()};const step=(m,ms)=>{now+=ms;m.tick()};const url=f=>'file:///game/audio/bgm/'+f;
(async()=>{
let m=new M();assert.equal(m.volume,.25);assert.equal(m.muted,false);assert.equal(state(true,'end',19),'LOBBY');for(const p of ['hide','women','patrol','letter','letterPolice','decision','womenmove','reveal'])assert.equal(state(false,p,19),'NIGHT');for(const p of ['move','escape','polmove','act','false','goulston','goulstonPolice','nightreview']){assert.equal(state(false,p,15),'INVESTIGATION');assert.equal(state(false,p,16),'PURSUIT');assert.equal(state(false,p,undefined),'INVESTIGATION')}assert.equal(state(false,'end',19),'LOBBY');console.log('PASS public phase map incl. boundary 4/3 remaining');
m.ensure();await flush();step(m,3000);let lobby=m.decks.get('LOBBY');assert(lobby.playing&&lobby.a.loop);assert.equal(lobby.a.volume,.25);let num=created.length;for(let i=0;i<20;i++)m.select('LOBBY');m.gesture();assert.equal(created.length,num);console.log('PASS default, loop and same-state non-restart');
m.select('NIGHT');await flush();let night=m.decks.get('NIGHT');step(m,1500);assert(Math.abs(lobby.mix-.5)<1e-9&&Math.abs(night.mix-.5)<1e-9);step(m,1500);assert.equal(m.decks.size,1);assert(lobby.a.paused);console.log('PASS 3000 ms crossfade and old deck cleanup');
modes[url('investigation.mp3')]='pending';m.select('INVESTIGATION');let pending=m.decks.get('INVESTIGATION');m.select('PURSUIT');await flush();pending.a.resolve();await flush();step(m,3000);assert.equal(m.decks.size,1);assert.equal(m.state,'PURSUIT');assert(!m.decks.has('INVESTIGATION'));console.log('PASS rapid switch and stale promise invalidation');
m.setVolume(.63);m.setMuted(true);assert.equal(m.decks.get('PURSUIT').a.volume,0);m.setMuted(false);assert.equal(m.decks.get('PURSUIT').a.volume,.63);let reload=new M();assert.equal(reload.volume,.63);assert.equal(reload.muted,false);m.setMuted(true);m.select('NIGHT');assert.equal(m.decks.size,0);m.setMuted(false);await flush();step(m,3000);assert.equal(m.decks.size,1);assert.equal(m.state,'NIGHT');console.log('PASS volume, mute, preference persistence, muted transition');
night=m.decks.get('NIGHT');m.select(state(false,'end',19));await flush();step(m,1500);
lobby=m.decks.get('LOBBY');assert.equal(night.mix,.5);assert.equal(lobby.mix,.5);
step(m,1500);assert(night.a.paused&&lobby.playing&&lobby.a.loop);m.select(state(true,'end',19));
assert.equal(m.decks.get('LOBBY'),lobby);assert.equal(m.fade,null);console.log('PASS closing music and uninterrupted return to menu');
m.duckFor();step(m,120);assert(Math.abs(m.duck-.675)<1e-9);step(m,120);assert.equal(m.duck,.35);
step(m,2410);assert.equal(m.duck,.35);step(m,310);assert(Math.abs(m.duck-.675)<1e-9);step(m,310);
assert.equal(m.duck,1);assert.equal(m.duckEnvelope,null);
m.duckFor();step(m,120);let duckAtSkip=m.duck;m.unduck();assert.equal(m.duck,duckAtSkip);step(m,620);
assert.equal(m.duck,1);assert.equal(m.duckEnvelope,null);console.log('PASS timed ducking and smooth release on skip');
modes[url('night.ogg')]='fail';modes[url('night.mp3')]='fail';m.select('NIGHT');await flush();step(m,3000);assert.equal(m.status,'音檔缺失／無法播放');assert.equal(m.decks.size,0);modes[url('night.mp3')]='ok';step(m,5001);m.gesture();await flush();step(m,3000);assert.equal(m.decks.get('NIGHT').a.src,url('night.mp3'));console.log('PASS missing media safe silence + same-track MP3 fallback');
modes[url('night.ogg')]='ok';let reuse=new M();reuse.select('NIGHT');await flush();step(reuse,3000);
let reusedNight=reuse.decks.get('NIGHT'),lateError=reusedNight.a.onerror;
reuse.select('INVESTIGATION');await flush();step(reuse,700);reuse.select('NIGHT');
assert.equal(reuse.decks.get('NIGHT'),reusedNight);
lateError();await flush();
let fallback=reuse.decks.get('NIGHT');assert.equal(fallback.a.src,url('night.mp3'));assert.equal(fallback.mix,0);
lateError();step(reuse,3000);assert.deepEqual([...reuse.decks.values()],[fallback]);assert.equal(fallback.mix,1);
reuse.dispose();console.log('PASS late media error after reusing a fading track');
modes[url('lobby.mp3')]='block';let a=new M();a.ensure();await flush();assert.equal(a.status,'等待互動');modes[url('lobby.mp3')]='ok';a.gesture();await flush();step(a,3000);assert(a.decks.get('LOBBY').playing);a.dispose();assert.equal(a.decks.size,0);assert(a.disposed);m.dispose();console.log('PASS autoplay recovery and cleanup');

ctx.location.protocol='http:';
async function startWarmup(bufferEnd){
 storage={};
 const manager=new M();
 manager.ensure();
 await flush();
 const current=manager.decks.get('LOBBY').a;
 current.buffered={length:1,start:()=>0,end:()=>bufferEnd};
 current.onprogress();
 assert.equal(manager.preloaded,null,'no preload during the opening fade');
 step(manager,3000);
 return {manager,current};
}
const warm=await startWarmup(5);
assert.equal(warm.manager.preloaded,null,'a small buffer does not start another download');
warm.current.buffered={length:1,start:()=>0,end:()=>10};
warm.current.onprogress();
const prepared=warm.manager.preloaded.a;
assert.equal(warm.manager.preloaded.state,'NIGHT');
assert(prepared.paused);
assert.equal(prepared.sourceWrites,1);
warm.current.onprogress();
assert.equal(warm.manager.preloaded.a,prepared);
warm.manager.select('NIGHT');
await flush();
assert.equal(warm.manager.decks.get('NIGHT').a,prepared);
assert.equal(prepared.sourceWrites,1,'promotion preserves the loaded source');
assert.equal(warm.manager.preloaded,null);
warm.manager.dispose();
console.log('PASS next track preloads after buffering and plays from the same media element');

const stalled=await startWarmup(10);
const unused=stalled.manager.preloaded.a;
stalled.current.onwaiting();
stalled.current.onprogress();
assert.equal(unused.src,'');
assert.equal(stalled.manager.preloaded,null,'a stalled current track cancels speculative loading');
stalled.manager.dispose();

const skipped=await startWarmup(10);
const stale=skipped.manager.preloaded.a;
skipped.manager.select('PURSUIT');
assert.equal(stale.src,'');
assert.equal(skipped.manager.preloaded,null);
skipped.manager.dispose();

for(const stop of [manager=>manager.setMuted(true),manager=>manager.setVolume(0),manager=>manager.dispose()]){
 const muted=await startWarmup(10);
 const cancelled=muted.manager.preloaded.a;
 stop(muted.manager);
 assert.equal(cancelled.src,'');
 assert.equal(muted.manager.preloaded,null);
 muted.manager.dispose();
}
console.log('PASS preload is released on buffering stalls, skipped tracks, mute and teardown');
})().catch(e=>{console.error(e);process.exitCode=1});
