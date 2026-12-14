// DeepSeek Flash ranked the existing presets once for these twelve generic device
// profiles. Match locally so a new player never needs to share diagnostics to get a pick.
const picks = {
  ios: ['ios', 'Half resolution and a 60 FPS cap keep memory use down on iPhone and iPad.'],
  software: ['potato', 'Half resolution and a 60 FPS cap ease the load until hardware acceleration is available.'],
  mobile: ['potato', 'Half resolution gives your mobile GPU fewer pixels to draw at 60 FPS.'],
  mobileFast: ['balanced', 'Start at full resolution with the in-game frame limiter on this phone or tablet.'],
  lowMemory: ['potato', 'Half resolution and a 60 FPS cap leave more memory for beatmaps and skins.'],
  fourLight: ['potato', 'With limited CPU threads and lightweight graphics, start at half resolution and 60 FPS.'],
  four: ['balanced', 'Keep full resolution and let the game limit frames to leave room for audio and input.'],
  integrated: ['balanced', 'At this screen size, try full resolution with the in-game frame limiter.'],
  integratedHi: ['battery', 'Your display has a lot of pixels for this GPU. Try 75% resolution and a 60 FPS cap.'],
  desktop: ['balanced', 'Start with full resolution and the in-game frame limiter on this GPU.'],
  fast: ['competitive', 'Your high-refresh display and gaming GPU can benefit from uncapped rendering at full resolution.'],
  unknown: ['balanced', 'Start at full resolution with the in-game frame limiter. You can adjust it in Options.'],
};
const names = { balanced:'Balanced', competitive:'Competitive', potato:'Low-end', battery:'Battery saver', ios:'iPhone / iPad' };

export function profile(d, light, ios, mobile) {
  if (ios) return 'ios';
  if (d.softwareRenderer) return 'software';
  const cpu = d.cpuThreads, ram = d.deviceMemoryGb;
  if (mobile) return cpu >= 8 && ram >= 6 ? 'mobileFast' : 'mobile';
  if (ram && ram <= 4) return 'lowMemory';
  if (cpu && cpu <= 4) return light ? 'fourLight' : 'four';
  if (light) {
    const [w,h] = (d.physicalResolution || '').split(' × ').map(Number);
    return w * h > 1920 * 1080 ? 'integratedHi' : 'integrated';
  }
  const gaming = /GeForce (RTX|GTX 1[06])|Radeon (?:\(TM\) )?RX [56789]\d{3}|Arc\(TM\) [AB]\d{3}/i.test(d.gpuRenderer);
  if (gaming && cpu >= 8 && d.measuredRefreshHz >= 120) return 'fast';
  return /GeForce|Radeon|Arc\(TM\)/i.test(d.gpuRenderer) ? 'desktop' : 'unknown';
}

const style = `
#nb-intro { padding:0; border:1px solid #514435; border-radius:20px; background:#201c18; color:#f8eedf;
 width:min(820px,94vw); max-width:none; max-height:92dvh; overflow:auto; overscroll-behavior:contain;
 font:16px/1.48 var(--l-body); box-shadow:0 25px 100px #0009; animation:nb-in .28s ease-out }
#nb-intro::backdrop { background:#100e0cbf; backdrop-filter:blur(8px) }
#nb-intro .nb-layout { display:grid; grid-template-columns:30% 1fr; min-height:460px }
#nb-intro aside { position:relative; overflow:hidden; background:#e6c699; color:#211c17; padding:24px;
 display:flex; flex-direction:column; justify-content:space-between; font:700 22px var(--l-head) }
#nb-intro aside small { font:600 11px var(--mono); letter-spacing:.15em }
#nb-intro svg { position:absolute; width:100%; height:100%; inset:0 }
#nb-intro .nb-track { stroke-dasharray:1; animation:nb-trace .8s ease-out both }
#nb-intro .nb-ring { transform-origin:center; transform-box:fill-box; animation:nb-beat 1.65s ease-out 2 both }
#nb-intro section { padding:clamp(22px,4vw,40px); display:flex; flex-direction:column; min-width:0 }
#nb-intro header { display:flex; gap:7px; align-items:center; color:#e7c595; font:600 12px var(--mono); letter-spacing:.11em }
#nb-intro header i { width:32px; height:3px; border-radius:4px; background:currentColor }
#nb-intro header i:last-child { opacity:.22 }
#nb-intro[data-step="2"] header i { opacity:1 }
#nb-intro header span { margin-right:auto }
#nb-intro h2 { font:700 clamp(26px,3vw,34px)/1.12 var(--l-head); letter-spacing:-.03em; margin:21px 0 12px; overflow-wrap:anywhere }
#nb-intro p { margin:8px 0 14px; color:#e0d4c6 }
#nb-intro .nb-note { font-size:14px; line-height:1.55; color:#cabab0 }
#nb-intro .nb-box { margin:17px 0; padding:16px 18px; background:#2e2822; border-radius:12px; border-left:3px solid #e6c699 }
#nb-intro .nb-box b { font:600 21px var(--l-head); color:#f4d8ac }
#nb-intro .nb-box p { margin:5px 0 0; font-size:15px }
#nb-intro .nb-alert { background:#392c1f; padding:12px; font-size:14px; color:#ffd89f; border-radius:8px; overflow-wrap:anywhere }
#nb-intro .nb-alert code { user-select:all }
#nb-intro footer { display:flex; gap:12px; margin-top:auto; padding-top:12px; flex-wrap:wrap }
#nb-intro button { background:transparent; color:#f3e8d9; border:1px solid #72604b; border-radius:9px; padding:11px 16px; font-weight:600; cursor:pointer }
#nb-intro button:first-child { background:#ebce9f; border-color:#ebce9f; color:#241d14 }
#nb-intro button:hover { border-color:#ffe6bd; box-shadow:inset 0 0 0 1px #ffe6bd }
#nb-intro .nb-copy { animation:nb-in .2s ease-out }
#nb-intro .nb-copy h2:focus { outline:none }
@keyframes nb-in { from { opacity:0; transform:translateY(8px) } }
@keyframes nb-beat { from { opacity:0; transform:scale(1.7) } 28% { opacity:1 } to { opacity:0; transform:scale(1) } }
@keyframes nb-trace { from { stroke-dashoffset:1 } to { stroke-dashoffset:0 } }
@media(max-width:670px) {
 #nb-intro .nb-layout { display:flex; flex-direction:column; min-height:0 }
 #nb-intro aside { flex-direction:row; align-items:center; padding:13px 22px; font-size:19px }
 #nb-intro svg { display:none }
 #nb-intro footer { gap:8px }
 #nb-intro button { flex:1 1 auto; padding:10px; font-size:15px }
}
@media(prefers-reduced-motion:reduce) {
 #nb-intro, #nb-intro * { animation:none !important }
 #nb-intro .nb-ring { opacity:0 }
}
`;

function warning(d) {
  if (!d.webgl2) return '<p class="nb-alert" role="alert"><strong>WebGL 2 is unavailable.</strong> Enable graphics acceleration and restart your browser. The game needs WebGL 2 to run.</p>';
  if (!d.softwareRenderer) return '';
  const ua = navigator.userAgent;
  const help = /Firefox\//.test(ua) ? 'Check Graphics in <code>about:support</code> and enable hardware acceleration in Settings → Performance.'
    : /Chrome\//.test(ua) ? 'Open <code>' + (/Edg\//.test(ua) ? 'edge' : 'chrome') + '://settings/system</code> and turn on graphics acceleration.'
    : 'Enable hardware acceleration in your browser settings.';
  return '<p class="nb-alert" role="alert"><strong>Hardware acceleration appears to be off.</strong> Your CPU is drawing the game. ' + help + ' Restart the browser to check again.</p>';
}

export async function showSetup(launcher, player, isLightGpu) {
  const box = document.createElement('dialog');
  box.id = 'nb-intro';
  box.setAttribute('aria-labelledby','nb-title');
  box.innerHTML = `<style>${style}</style><div class="nb-layout">
    <aside aria-hidden="true">Nanbeige!
      <svg viewBox="0 0 240 460" fill="none" stroke="currentColor">
        <circle cx="176" cy="146" r="118" opacity=".18"/><circle cx="64" cy="320" r="112" opacity=".18"/>
        <path d="M-25 388 L60 320 Q194 267 119 232 T176 146 L270 80" stroke-width="46" opacity=".09"/>
        <path d="M-25 388 L60 320 Q194 267 119 232 T176 146 L270 80" pathLength="1" class="nb-track" stroke-width="3"/>
        <g fill="#e6c699" stroke-width="3"><circle cx="60" cy="320" r="28"/><circle cx="119" cy="232" r="28"/><circle cx="176" cy="146" r="28"/></g>
        <circle cx="176" cy="146" r="35" class="nb-ring" stroke-width="2"/>
        <g fill="currentColor" stroke="none" font-family="Chakra Petch" font-size="24" text-anchor="middle">
          <text x="60" y="328">1</text><text x="119" y="240">2</text><text x="176" y="154">3</text>
        </g>
      </svg><small>CLOSED BETA</small>
    </aside>
    <section><header><span>01 / 02 · DEVICE CHECK</span><i></i><i></i></header>
      <div class="nb-copy" aria-live="polite"><h2 id="nb-title" tabindex="-1" autofocus>Checking your device…</h2><p>Measuring display refresh and checking WebGL locally.</p></div>
      <footer><button type="button" disabled>Checking…</button><button type="button">Keep my settings</button></footer>
    </section></div>`;
  launcher.root.append(box);
  const copy = box.querySelector('.nb-copy'), [yes,no] = box.querySelectorAll('button');
  let done;
  const closed = new Promise(resolve => { done = resolve; });
  box.onclose = () => {
    try { if (player) localStorage.setItem(player.key, 'done'); } catch { }
    box.remove();
    done();
  };
  function telemetry() {
    box.dataset.step = '2';
    box.querySelector('header span').textContent = '02 / 02 · TELEMETRY';
    copy.innerHTML = `<h2 id="nb-title">Help us catch the stutters.</h2>
      <p>One late frame can break a combo. With just 50 beta players, your setup might be the only one that shows us a problem.</p>
      <div class="nb-box"><b>Every map helps.</b><p>Sharing frame times lets us spot tiny freezes that average FPS hides and check whether the next patch fixes them on machines like yours.</p></div>
      <p class="nb-note">Optional reports include startup times, frame timings, device and browser details, game screens and scrubbed error logs. They exclude your account and chat. Raw reports expire after 30 days.</p>
      <p class="nb-note">Your choice won’t affect access. Change it in Options → Telemetry privacy. <a href="/web/wiki/Privacy" target="_blank" rel="noopener">Privacy policy</a></p>`;
    copy.style.animation = 'none';
    void copy.offsetWidth;
    copy.style.animation = '';
    yes.hidden = false;
    yes.disabled = false;
    yes.textContent = launcher.o.telemetry ? 'Keep sharing' : 'Share telemetry';
    no.textContent = launcher.o.telemetry ? 'Turn sharing off' : 'No thanks';
    const finish = enabled => { launcher.setTelemetryPreference(enabled); box.close(); };
    yes.onclick = () => finish(true);
    no.onclick = () => finish(false);
    box.scrollTop = 0;
    box.querySelector('h2').tabIndex = -1;
    box.querySelector('h2').focus({preventScroll:true});
  }
  no.onclick = telemetry;
  try {
    box.showModal();
    await Promise.race([launcher.statusCtrl.initialDiagnostics, closed, new Promise(r => setTimeout(r, 2400))]).catch(() => {});
    if (box.open && !box.dataset.step) {
      const d = launcher.statusCtrl.diagData;
      const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const id = d ? profile(d, isLightGpu(d.gpuRenderer), ios, /Android/i.test(navigator.userAgent)) : 'unknown';
      const [preset, reason] = picks[id];
      copy.innerHTML = `<h2 id="nb-title"></h2><p class="nb-note"></p>${d ? warning(d) : ''}
        ${d?.webgl2 ? `<div class="nb-box"><b>${names[preset]}</b> · DeepSeek pick<p>${reason}</p></div>
        <p class="nb-note">Matched on this device. DeepSeek receives no device data. You can change presets in Options.</p>` : ''}`;
      copy.querySelector('h2').textContent = player ? 'Welcome, ' + player.username : 'Device setup';
      copy.querySelector('.nb-note').textContent = d ? [d.gpuClean, d.cpuThreads && d.cpuThreads + ' CPU threads', d.physicalResolution, d.measuredRefreshHz >= 30 && '~' + d.measuredRefreshHz + ' Hz'].filter(Boolean).join(' · ') : 'Device check unavailable. Your current settings will stay in place.';
      yes.hidden = !d?.webgl2;
      yes.disabled = false;
      yes.textContent = 'Use ' + names[preset];
      yes.onclick = () => {
        launcher.root.querySelector('#ln-presets [data-p="' + preset + '"]').click();
        launcher.root.querySelector('#ln-perfhint').hidden = true;
        telemetry();
      };
    }
    await closed;
  } finally { box.remove(); }
}
