// Run from frontend: node --test tests/cold-start.test.cjs
// No real network, credentials or Firestore writes are used by these tests.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const source = fs.readFileSync(path.join(__dirname, '../src/services/api.ts'), 'utf8');
function compile(base) {
  const compiled = ts.transpileModule(source.replace('import.meta.env', `({ VITE_API_BASE_URL: ${JSON.stringify(base)} })`), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
    reportDiagnostics: true
  });
  assert.equal(compiled.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  return compiled.outputText;
}
const cloud = 'https://surveyhub-gateway.onrender.com';

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json' }
});
const ready = () => json({ status: 'ready' });
function harness(respond, base = 'https://gateway.example') {
  const calls = [], events = [];
  let now = 0;
  const exports = {};
  const sandbox = { exports, Response, Event, AbortSignal,
    Date: { now: () => now },
    setTimeout: (callback, ms) => { now += ms; queueMicrotask(callback); },
    window: { dispatchEvent: event => events.push(event.type) },
    fetch: async (url, init) => {
      const call = { url, path: new URL(url).pathname, method: init.method || 'GET', init };
      calls.push(call); return respond(call, calls.length);
    }
  };
  vm.runInNewContext(compile(base), sandbox);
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

// FIX 02: verify the direct wake-up hints overlap Gateway readiness and cannot
// authorize requests or send credentials. A pending mock represents cold start.
test('login and dashboard wake in parallel before the Gateway is ready', async () => {
  let releaseReady;
  const h = harness(c => {
    if (c.init.mode === 'no-cors') return new Promise(() => {});
    if (c.path === '/ready/auth') return new Promise(resolve => { releaseReady = resolve; });
    return json({token:'test'});
  }, cloud);
  h.api.warmUp('auth', 'survey');
  const login = h.api.login('x','password');
  assert.deepEqual(h.calls.map(c=>c.url), [
    'https://surveyhub-auth.onrender.com/health',
    'https://surveyhub-survey.onrender.com/health',
    cloud + '/ready/auth'
  ]);
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
  for (const c of h.calls.slice(0,2)) {
    assert.equal(c.method,'GET'); assert.equal(c.init.credentials,'omit');
    assert.equal(c.init.mode,'no-cors'); assert.equal(c.init.headers,undefined);
    assert.equal(c.init.body,undefined); assert.equal(c.init.referrerPolicy,'no-referrer');
  }
  releaseReady(ready());
  assert.equal((await login).token,'test');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
});
test('anonymous survey and response start together without waking Auth', async () => {
  const h = harness(c => c.init.mode==='no-cors' ? new Promise(()=>{}) : c.path.startsWith('/ready/') ? ready() : json({}), cloud);
  h.api.warmUp('survey','response');
  await h.api.publicSurvey('code');
  await h.api.submit('code',[]);
  assert.deepEqual(h.calls.filter(c=>c.init.mode==='no-cors').map(c=>c.url), [
    'https://surveyhub-survey.onrender.com/health',
    'https://surveyhub-response.onrender.com/health'
  ]);
  assert.equal(h.calls.filter(c=>c.method==='POST').length,1);
});
test('local and other Gateways never contact the Render deployment', async () => {
  const h = harness(c=>c.path.startsWith('/ready/') ? ready() : json({}), 'http://localhost:7000');
  h.api.warmUp('auth','survey','response');
  await h.api.login('x','password');
  assert.deepEqual(h.calls.map(c=>c.url), ['http://localhost:7000/ready/auth','http://localhost:7000/api/auth/login']);
});
test('opaque warm-up and failed hints never bypass Gateway readiness', async () => {
  const h = harness(c => {
    if (c.init.mode==='no-cors') {
      if (c.url.includes('-auth.')) return {type:'opaque',status:0};
      throw new Error('network unavailable');
    }
    return json({},404);
  }, cloud);
  h.api.warmUp('auth','survey');
  await assert.rejects(h.api.login('x','password'),e=>e.code==='READINESS_CONFIG');
  assert.equal(h.calls.filter(c=>c.method==='POST').length,0);
});
test('completed warm-up hints are deduplicated without polling', async () => {
  const h = harness(()=>({type:'opaque',status:0}), cloud);
  h.api.warmUp('auth','auth');
  // Flush the hint's then/catch/finally chain.
  for(let i=0;i<8;i++) await Promise.resolve();
  h.api.warmUp('auth');
  assert.equal(h.calls.length,1);
});
