import test from 'node:test';
import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { Globals } from '../../configs/globals.js';
import Kan360Source from '../../sources/kan360.js';
import { createTrace, runWithTrace, finishTrace, useAsyncLocalStorage } from '../../utils/pipeline-trace.js';
import { withMockFetch } from '../helpers/context.js';

test('SenPlayer bounds a slow 360 lookup only for automatic matches', async () => {
  Globals.init({VOD_REQUEST_TIMEOUT:'6000'});
  useAsyncLocalStorage(AsyncLocalStorage);
  const source = new Kan360Source();
  const lookup = async (method, path, keyword) => {
    const trace = createTrace(method, path, 'local');
    try { return await runWithTrace(trace, () => source.search(keyword)); }
    finally { finishTrace(trace, false); }
  };
  let aborted = 0;
  const slow = (url, {signal}) => new Promise((resolve,reject) => {
    const timer = setTimeout(() => resolve(Response.json({data:{longData:{rows:[{id:1}]}}})), 2000);
    signal.addEventListener('abort', () => {
      aborted++;
      clearTimeout(timer);
      reject(signal.reason);
    }, {once:true});
  });
  const result = await withMockFetch(slow, () => Promise.all([
    lookup('POST','/api/v2/match','auto'),
    lookup('GET','/api/v2/search/episodes','manual')
  ]));
  assert.equal(aborted, 1);
  assert.deepEqual(result, [[], [{id:1}]]);
});
