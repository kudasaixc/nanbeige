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
  let username = 'TestPlayer';
  page.on('pageerror',e=>failures.push(e.message));
  page.setDefaultTimeout(6000);
  await page.route('**/*',async r=>{
   const u = new URL(r.request().url()), path = u.pathname;
   if (u.origin!=='https://setup.test' || path.startsWith('/api/xc/tm/')) { failures.push(path); return r.abort(); }
   if (path==='/') return r.fulfill({contentType:'text/html',headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'},body:html});
   if (path==='/api/xc/beta/status') return r.fulfill({json:{active:true,username}});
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
  await page.locator('#tab-options').click();
  await page.locator('#ln-setup').click();
  await box.getByText('Device setup',{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await box.waitFor({state:'detached'});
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
