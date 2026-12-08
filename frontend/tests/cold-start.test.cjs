// Run from frontend: node --test tests/cold-start.test.cjs
// No real network, credentials or Firestore writes are used by these tests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/services/api.ts'), 'utf8')
  .replace('import.meta.env', '({ VITE_API_BASE_URL: "https://gateway.example" })');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  reportDiagnostics: true
});
assert.equal(compiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' }
});
const ready = () => json({ status: 'ready' });
function harness(respond) {
  const calls = [], events = [];
  let now = 0;
  const exports = {};
  const sandbox = { exports, Response, Event, AbortSignal,
    Date: { now: () => now },
    setTimeout: (callback, ms) => { now += ms; queueMicrotask(callback); },
    window: { dispatchEvent: event => events.push(event.type) },
    fetch: async (url, init) => {
      const call = { path: new URL(url).pathname, method: init.method || 'GET', init };
      calls.push(call); return respond(call, calls.length);
    }
  };
  vm.runInNewContext(compiled.outputText, sandbox);
  return { api: exports.api, calls, events };
}
test('cold start 503, HTML startup page, then login exactly once', async () => {
  let probes = 0;
  const h = harness(c => c.path.startsWith('/ready/')
    ? (++probes === 1 ? json({status:'starting'},503) : probes === 2 ? new Response('<html>Starting</html>', {headers:{'content-type':'text/html'}}) : ready())
    : json({token:'test',user:{email:'test@example.invalid'}}));
  assert.equal((await h.api.login('test@example.invalid','password')).token, 'test');
  assert.equal(probes, 3);
  assert.equal(h.calls.filter(c => c.method === 'POST').length, 1);
});
test('parallel readiness calls are deduplicated and success cached', async () => {
  const h = harness(() => ready());
  await Promise.all([h.api.prepare('auth'), h.api.prepare('auth')]);
  await h.api.prepare('auth');
  assert.equal(h.calls.length, 1);
});
test('readiness timeout never sends the mutation', async () => {
  const h = harness(() => json({status:'starting'},503));
  await assert.rejects(h.api.submit('code',[]), e => e.code === 'NOT_READY');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
});
test('missing readiness endpoint reports configuration problem without a POST', async () => {
  const h = harness(() => json({},404));
  await assert.rejects(h.api.login('x','password'), e => e.code === 'READINESS_CONFIG');
  assert.equal(h.calls.length,1);
});
test('502 after submission does not retry the POST', async () => {
  const h = harness(c => c.path.startsWith('/ready/') ? ready() : json({},502));
  await assert.rejects(h.api.submit('code',[]), e => e.status === 502 && /may have been processed/.test(e.message));
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
  assert.equal(h.calls[0].path,'/ready/response');
});
test('connection lost after a write does not retry the POST', async () => {
  const h = harness(c => { if(c.path.startsWith('/ready/')) return ready(); throw new Error('aborted'); });
  await assert.rejects(h.api.submit('code',[]), e => /may have been processed/.test(e.message));
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
});
test('401 on protected route retains existing session-expiry behavior', async () => {
  const h = harness(c => c.path.startsWith('/ready/') ? ready() : json({code:'UNAUTHORIZED'},401));
  await assert.rejects(h.api.list('fake-token'), e => e.status===401);
  assert.deepEqual(h.events,['surveyhub:unauthorized']);
});
test('public survey, response results and CSV use appropriate readiness paths', async () => {
  const h = harness(c => c.path.startsWith('/ready/') ? ready() : c.path.endsWith('/export') ? new Response('question,answer\n', {headers:{'content-type':'text/csv; charset=utf-8'}}) : json({}));
  await h.api.publicSurvey('code'); await h.api.results('id','token');
  const csv = await h.api.exportCsv('id','token');
  assert.equal(await csv.text(),'question,answer\n');
  assert.deepEqual(h.calls.filter(c=>c.path.startsWith('/ready/')).map(c=>c.path),['/ready/survey','/ready/response']);
});
