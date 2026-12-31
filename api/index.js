// SenPlayer adapter for LogVar danmu_api, AGPL-3.0. See LICENSE.
import { getCache } from '@vercel/functions';
import { pipeline } from 'node:stream/promises';
import { randomInt } from 'node:crypto';
import { handleRequestWithTrace } from '../danmu_api/worker.js';
import { getBangumi } from '../danmu_api/apis/dandan-api.js';
const domestic = ['tencent','iqiyi','imgo','sohu'];
const animation = ['bilibili','dandan','animeko','bahamut'];
const direct = [...domestic, ...animation];
const config = {
  SOURCE_ORDER:'360,iqiyi,tencent,bilibili,imgo,sohu,douban,dandan,animeko,bahamut',
  MERGE_SOURCE_PAIRS:[domestic.join('&'),animation.join('&'), ...direct].join(','),
  PLATFORM_ORDER:'qq&qiyi&imgo&sohu&bilibili1&dandan&animeko&bahamut,qq,qiyi,bilibili1,imgo,youku,sohu,dandan,animeko,bahamut',
  GROUP_MINUTE:'1', YOUKU_CONCURRENCY:'6',
  TENCENT_CONCURRENCY:'10', IQIYI_CONCURRENCY:'10',
  SEARCH_CACHE_MINUTES:'30', COMMENT_CACHE_MINUTES:'20',
  DANMU_LIMIT:'0', RATE_LIMIT_MAX_REQUESTS:'12',
  LOG_LEVEL:'warn', FAVORITE_REQUIRE_ADMIN:'true'
};
const local = new Map();
async function save(key, value) {
  if(local.size >= 32) local.delete(local.keys().next().value);
  local.set(key, [Date.now()+3600000,value]);
  try { await getCache().set(key,value,{ttl: 3600, name:'Episode catalog'}); }
  catch { console.warn('Catalog cache write unavailable'); }
}
async function load(key) {
  const row = local.get(key);
  if(row && row[0] > Date.now()) return row[1];
  try { return await getCache().get(key); } catch { return null; }
}
const fail = (res,status) => res.status(status).json({success:false,errorCode:status,errorMessage: status===404?'Not found':'Request failed'});
export default async function handler(req,res) {
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  const token = process.env.TOKEN;
  const url = new URL(req.url,'https://senplayer.invalid');
  const [,key,...parts] = url.pathname.split('/');
  if(!token || token.length<20 || key!==token) return fail(res,404);
  const path=parts.filter(Boolean).join('/').replace(/^(?:(?:api\/)?v2\/|api\/)+/,'');
  if (!path && ['GET','HEAD'].includes(req.method)) return res.status(200).json({success:true,service:'SenPlayer',api:'v2'});
  const action = path.match(/^(?:search\/(?:anime|episodes)|match|(?:comment|bangumi)\/(\d{1,10}))$/);
  if(!action || req.method!==(path==='match'?'POST':'GET')) return fail(res,404);
  if(url.search.length>3000 || url.searchParams.has('url')) return fail(res,400);
  const id=Number(action[1]);
  const call=async (route,params,body)=>{
    const target = new URL('/'+token+'/api/v2/'+route,'https://senplayer.invalid');
    target.search=params.toString();
    const r=new Request(target,{method:req.method,headers:{'content-type':'application/json'},body});
    return handleRequestWithTrace(r,{...config,TOKEN:token},'vercel',req.headers['x-real-ip'] || 'player');
  };
  const send=async r=>{
    res.setHeader('Content-Type',r.headers.get('content-type')||'application/json');
    // Send large comment payloads without buffering a second copy in the adapter.
    res.status(r.status);
    if (!r.body) return res.end();
    await pipeline(r.body, res);
  };
  try {
    if(id) {
      const group=await load('episodes-v1-'+Math.floor(id/10000));
      if(!group) return fail(res,404);
      const n=id%10000;
      if(path.startsWith('bangumi/')) {
        const bangumi=group.shows[n];
        return bangumi ? res.status(200).json({success:true,errorCode:0,errorMessage:'',bangumi}) : fail(res,404);
      }
      const video=group.urls[n];
      if(!video) return fail(res,404);
      const params=new URLSearchParams({url:video});
      if(url.searchParams.get('format')==='xml') params.set('format','xml');
      return await send(await call('comment',params));
    }
    let body;
    if(path==='match') {
      const input=typeof req.body==='string'?JSON.parse(req.body):req.body;
      if(!input?.fileName || typeof input.fileName!=='string' || input.fileName.length>512) return fail(res,400);
      body=JSON.stringify({fileName:input.fileName});
    }
    const result=await call(path,url.searchParams,body);
    if(!result.ok) return await send(result);
    const data=await result.json();
    const bucket=randomInt(10000,210000);
    const urls=[], shows=[];
    const add=e=>{
      if(!e.url || urls.length>=9999) return false;
      e.episodeId=bucket*10000+urls.length;
      // The catalog must retain the source for non-URL anime episode IDs.
      const label=e.episodeTitle?.match(/^【(dandan|animeko|bahamut)】/)?.[1];
      const video=label && /^\d+$/.test(e.url) ? label+':'+e.url : e.url;
      urls.push(video);
      return true;
    };
    if(data.matches) data.matches=data.matches.filter(add);
    for(const a of (data.animes||[])) {
      let show=a;
      if(!a.episodes) {
        const detail=await getBangumi('/api/v2/bangumi/'+a.animeId);
        show=(await detail.json()).bangumi;
      }
      if(!show) continue;
      show.episodes=(show.episodes||[]).filter(add);
      a.animeId=show.animeId=bucket*10000+shows.length;
      a.bangumiId=show.bangumiId=String(a.animeId);
      shows.push(show);
    }
    if(urls.length) await save('episodes-v1-'+bucket,{urls,shows});
    return res.status(200).json(data);
  } catch (err) {
    console.warn('Player request failed',err.name);
    if (res.headersSent || res.destroyed) {
      if (!res.destroyed) res.destroy();
      return;
    }
    return fail(res,502);
  }
}
