// Exercise the real launcher with synthetic devices and a stubbed engine. No network traffic.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const source = fileURLToPath(new URL('../../osu/osu.Web/wwwroot',import.meta.url));
const root = process.env.SETUP_ROOT || source;
const html = (await readFile(root+'/index.html','utf8')).replace('main#[.{fingerprint}].js','main.js')
  .replace(/<link[^>]*rel="preload"[^>]*>/g,'').replace(/<script type="importmap">[\s\S]*?<\/script>/,'');
const browser = await chromium.launch();
try {
 for (const [width,renderer,apply] of [[1180,'ANGLE (Intel, Intel(R) UHD Graphics 620, D3D11)',true],[390,'SwiftShader',false],[900,'',false]]) {
  const page = await browser.newPage({locale:'fr-FR',viewport:{width,height:820}});
  const failures = [];
  let username = 'TestPlayer', loggedOut = 0;
  page.on('pageerror',e=>failures.push(e.message));
  page.setDefaultTimeout(6000);
  await page.route('**/*',async r=>{
   const u = new URL(r.request().url()), path = u.pathname;
   if (u.origin!=='https://setup.test' || path.startsWith('/api/xc/tm/')) { failures.push(path); return r.abort(); }
   if (path==='/') return r.fulfill({contentType:'text/html',headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'},body:html});
   if (path==='/web/beta') return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Beta</title><p>Logged out</p>'});
   if (path==='/api/v2/oauth/tokens/current' && r.request().method()==='DELETE') { loggedOut++; username=null; return r.fulfill({status:204,body:''}); }
   if (path==='/api/v2/me') return username ? r.fulfill({json:{id:7,username,avatar_url:'https://setup.test/api/xc/avatar/7?v=2'}}) : r.fulfill({status:401,body:''});
   if (path.startsWith('/api/xc/avatar/')) return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#e3c9a0"/><circle cx="32" cy="26" r="12" fill="#29241e"/><circle cx="32" cy="56" r="18" fill="#29241e"/></svg>'});
   if (path==='/api/xc/beta/status') return r.fulfill({json:{enabled:true,closed:true,active:!!username,username}});
   if (path.startsWith('/fonts/')) return r.fulfill({path:source+path});
   if (path.endsWith('.js')) {
    const body = path.startsWith('/_framework/') ? 'export const dotnet=new Proxy({download:()=>new Promise(()=>{})},{get:(obj,key)=>obj[key]||(()=>dotnet)})'
       : path.endsWith('respack-manifest.js') ? 'export default null' : await readFile(root+path,'utf8');
    return r.fulfill({contentType:'text/javascript',body});
   }
   return r.fulfill({status:404,body:''});
  });
  await page.addInitScript(renderer=>{
    Object.defineProperty(navigator,'hardwareConcurrency',{value:4});
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(t,...a){
      if(t!=='webgl2')return get.call(this,t,...a);
      return renderer?{getExtension:()=>null,getParameter:()=>renderer}:null;
    };
  },renderer);
  await page.goto('https://setup.test/');
  const box=page.locator('#nb-intro');
  await box.getByText('Welcome, TestPlayer').waitFor();
  assert.equal(await box.locator('.nb-alert').count(),+(width!==1180));
  assert(await box.evaluate(e=>e.scrollWidth<=e.clientWidth));
  if(width===1180)assert.equal(await box.locator('.nb-ring').evaluate(e=>getComputedStyle(e).animationIterationCount),'2');
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/intro'+width+'.png',animations:'disabled'});
  await box.getByText(apply?'Use Low-end':'Keep my settings',{exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('xc.launcher.v1')||'{}').telemetry===true),false);
  assert.equal(await box.getByText('Share telemetry',{exact:true}).isVisible(),true);
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/consent'+width+'.png',animations:'disabled'});
  await box.getByText(apply?'Share telemetry':'No thanks',{exact:true}).click();
  await box.waitFor({state:'detached'});
  const o=await page.evaluate(()=>JSON.parse(localStorage.getItem('xc.launcher.v1')));
  assert.equal(o.telemetry,apply);
  assert.equal(o.telemetryConsentExplicit,apply);
  assert.equal(o.renderScale,apply?50:100);
  await page.reload();
  await page.locator('#ln-play').waitFor();
  assert.equal(await box.count(),0);
  const userLink=page.locator('#ln-user'), logoutBtn=page.locator('#ln-logout');
  assert.equal(await userLink.isVisible(),true);
  assert.equal(await userLink.textContent().then(s=>s.trim()),'TestPlayer');
  assert.equal(await userLink.getAttribute('href'),'/web/users/7');
  assert.equal(await userLink.locator('img').getAttribute('src'),'/api/xc/avatar/7?v=2');
  assert.equal(await logoutBtn.isVisible(),true);
  assert.equal(await logoutBtn.getAttribute('title'),'Log out (TestPlayer)');
  assert((await userLink.boundingBox()).x < (await logoutBtn.boundingBox()).x);
  assert(await page.locator('.ln-top').evaluate(e=>e.scrollWidth<=e.clientWidth));
  if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/launcher'+width+'.png',animations:'disabled'});
  await page.locator('#tab-options').click();
  await page.locator('#ln-setup').click();
  await box.getByText('Device setup',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await box.waitFor({state:'detached'});
  await page.evaluate(()=>localStorage.setItem('xc.web.auth',JSON.stringify({session:true})));
  await Promise.all([page.waitForURL('https://setup.test/web/beta'), logoutBtn.click()]);
  assert.equal(loggedOut,1);
  assert.equal(await page.evaluate(()=>localStorage.getItem('xc.web.auth')),null);
  await page.goto('https://setup.test/');
  await page.locator('#ln-play').waitFor();
  assert.equal(await page.locator('#ln-user').count(),0);
  assert.equal(await page.locator('#ln-logout').count(),0);
  username='SecondPlayer';
  await page.goto('https://setup.test/?launch');
  await box.getByText('Welcome, SecondPlayer').waitFor();
  await box.getByText('Keep my settings').click();
  await box.locator('footer button').last().click();
  await page.waitForFunction(()=>globalThis.xcRenderScale>0);
  assert.deepEqual(failures,[]);
  console.log(width,'OK');
  await page.close();
 }
} finally { await browser.close(); }
