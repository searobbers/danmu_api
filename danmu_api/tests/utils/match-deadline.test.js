import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Globals } from '../../configs/globals.js';
import { httpGet, httpPost } from '../../utils/http-util.js';
import { createTrace, runWithTrace, finishTrace, useAsyncLocalStorage } from '../../utils/pipeline-trace.js';
import { withMockFetch } from '../helpers/context.js';

test('Automatic matches use one deadline across sources and leave manual searches alone', async () => {
  Globals.init({});
  useAsyncLocalStorage(AsyncLocalStorage);
  const match = createTrace('POST','/api/v2/match','local');
  const search = createTrace('GET','/api/v2/search/anime','local');
  let requests = 0;
  const fetch = async () => { requests++; return Response.json({ok:true}); };
  const url = 'https://example.com/test';
  try {
    match.startedAt -= 4000;
    search.startedAt -= 4000;
    await withMockFetch(fetch, async () => {
      await runWithTrace(match, async () => {
        await assert.rejects(httpGet(url), {name:'TimeoutError'});
        await assert.rejects(httpPost(url,{}), {name:'TimeoutError'});
        assert.equal(requests,0);
      });
      const result = await runWithTrace(search, () => httpGet(url));
      assert.equal(result.data.ok, true);
      assert.equal(requests, 1);
    });
  } finally {
    finishTrace(match,false);
    finishTrace(search,false);
  }
});
