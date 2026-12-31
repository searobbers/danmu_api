import {handleRequestWithTrace} from '../../worker.js';
import {getSourceByKey} from '../../sources/registry.js';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {Globals} from '../../configs/globals.js';
import {applyMergeLogic} from '../../utils/merge-util.js';

test('Merged catalogs dispatch source IDs, deduplicate, sort, and tolerate an offline source', async t => {
  const env={SOURCE_ORDER:'tencent,iqiyi,animeko,bahamut,dandan',TOKEN:randomUUID(),DANMU_LIMIT:'0',GROUP_MINUTE:'1',LOG_LEVEL:'error',RATE_LIMIT_MAX_REQUESTS:'20'};
  const req=async value=>handleRequestWithTrace(new Request('https://senplayer.invalid/'+env.TOKEN+'/api/v2/comment?url='+encodeURIComponent(value)),env,'vercel','local');
  for (const id of ['tencent','iqiyi','animeko','dandan','bahamut']) {
   const s=getSourceByKey(id);
   t.mock.method(s, 'getEpisodeDanmu', async real=> {
     if (real==='999') throw Error('deliberate offline source');
     return [{p:'11,1,16777215,0',m:id},{p:'5,1,16777215,0',m:'duplicate'}];
   });
   t.mock.method(s, 'formatComments', a=>a);
  }
  const merged = (await (await req('tencent:https://v.qq.com/test$$$iqiyi:https://www.iqiyi.com/test')).json()).comments;

  assert.equal(merged.length,3);
  assert.equal(Number(merged[0].p.split(',')[0]),5);
  assert.deepEqual(merged.map(item=>item.m).sort(),['duplicate','iqiyi','tencent']);
  for (const key of ['animeko:123','bahamut:456','dandan:789','animeko:123$$$bahamut:999']) {
   const response=await req(key);
   const data=await response.json();
   assert.equal(response.status,200);
   assert.equal(data.comments.length,2);
  }

});

test('Never combine absolute episode 13 with 1 in a split season', async () => {
  Globals.init({MERGE_SOURCE_PAIRS:'dandan&animeko,dandan,animeko', LOG_LEVEL:'error'});
  Globals.deployPlatform='vercel';
  function show(id, source, start) {
    return {animeId:id,bangumiId:String(id),animeTitle:'示例动画(2022)【TV动画】from '+source,
      aliases:[],source,type:'tvseries',typeDescription:'TV动画',startDate:'2022-01-01T00:00:00.000Z',
      links:Array.from({length:12},(_,i)=>({title:'【'+source+'】 第'+(start+i)+'话',url:String(id*100+i)}))};
  }
  for (const offset of [1,13]) {
    const pair=[show(10,'dandan',1),show(11,'animeko',offset)];
    Globals.animes=[...pair];
    await applyMergeLogic(pair);
    const merged=pair.flatMap(a=>a.links||[]).filter(e=>e.url.includes('$$$'));
    assert.equal(merged.length,offset===1?12:0);
  }
});
