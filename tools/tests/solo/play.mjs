// Offline SoloPlayer test. Use a fresh browser context with a local build
// served by tools/serve.py. No account, external requests or score uploads.
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const [url, chart, output] = process.argv.slice(2);
const base = new URL(url);
if (!['127.0.0.1', 'localhost'].includes(base.hostname) || !output)
    throw Error('Expected loopback URL, chart.osz and output path');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH ?? chromium.executablePath(), args: [
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
] });
const items = [], errors = [];
const start = Date.now();
const log = (...args) => console.log(((Date.now() - start) / 1000).toFixed(1), ...args);
let screen, build, completed = false, presses = 0, overlay = '';
try {
    const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, serviceWorkers: 'block' });
    await ctx.route('**/*', async route => {
        const request = route.request();
        const target = new URL(request.url());
        if (target.origin !== base.origin) return route.abort();
        if (target.pathname === '/api/xc/tm/session') return route.fulfill({ json: {} });
        if (target.pathname === '/api/xc/tm') {
            const batch = request.postDataJSON().items;
            for (const event of batch) {
                if (event.n === 'screen') log('entered', screen = event.to);
                if (event.n === 'overlay') log('overlay', overlay = event.to || '');
                if (event.k === 'w') log('window', event.scr, event.play, event.th.update.n, event.th.draw.n);
                if (event.k === 'w' || event.n === 'screen') items.push(event);
            }
            return route.fulfill({ json: { seq: Math.max(0, ...batch.map(event => event.q)) } });
        }
        return request.method() === 'GET' ? route.continue() : route.abort();
    });
    await ctx.addInitScript(() => localStorage.setItem('xc.launcher.v1', JSON.stringify({
        autoLaunch: true, startGate: false, fullscreen: false, telemetry: true,
        telemetryConsentExplicit: true, rev: 4, renderScale: 50,
    })));
    const page = await ctx.newPage();
    page.on('pageerror', e => { log('page error', e.message); errors.push(e.message); });
    page.on('console', message => {
        const line = message.text();
        if (line.includes('Nanbeige! build')) build = line;
        if (/Nanbeige! build|runtime .*logical|fatal|exception|entered |import|beatmap|Solo timing/i.test(line)) log(line.slice(0, 200));
    });
    const pause = ms => page.waitForTimeout(ms);
    async function waitFor(name, seconds) {
        const deadline = Date.now() + seconds * 1000;
        while (screen !== name && Date.now() < deadline) await pause(250);
        if (screen !== name && process.env.DEBUG_SOLO) await page.screenshot({ path: output + '-timeout.png' });
        if (screen !== name) throw Error('Timed out waiting for ' + name + ', last screen ' + screen);
    }
    await page.goto(new URL(process.env.DEBUG_SOLO ? '/?launch&log' : '/?launch', base).href);
    await waitFor('MainMenu', 240);
    await pause(7500);
    for (let i = 0; i < 3 && /FirstRunSetupOverlay|LoginOverlay/.test(overlay); i++) {
        await page.keyboard.press('Escape', { delay: 100 });
        await pause(5200);
    }
    log('drop');
    await page.evaluate(data => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([Uint8Array.from(atob(data), c => c.charCodeAt(0))], 'steady.osz'));
        window.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer }));
    }, readFileSync(chart).toString('base64'));
    await pause(9000);
    // The first activation of the logo schedules a login prompt. Close it
    // before sending either of the Play and Solo shortcuts.
    for (let i = 0; i < 6 && screen === 'MainMenu'; i++) {
        const dismiss = /FirstRunSetupOverlay|LoginOverlay/.test(overlay);
        await page.keyboard.press(dismiss ? 'Escape' : 'p', { delay: 100 });
        await pause(i === 0 || dismiss ? 4200 : 2400);
        if (process.env.DEBUG_SOLO) log('menu', i, screen, overlay);
    }
    await waitFor('SoloSongSelect', 60);
    await pause(4500);
    if (screen === 'SoloSongSelect') await page.keyboard.type('timing', { delay: 160 });
    await pause(4500);
    // Keep slower software renderers in the song even when delayed input
    // causes missed circles. The default mod picker opens in search mode.
    await page.keyboard.press('F1', { delay: 120 });
    for (let i = 0; i < 60 && !/ModSelectOverlay/.test(overlay); i++) await pause(250);
    if (!/ModSelectOverlay/.test(overlay)) throw Error('Mod picker did not open: ' + overlay);
    await pause(3000);
    await page.keyboard.type('nf', { delay: 240 });
    await pause(2800);
    await page.keyboard.press('Enter', { delay: 120 });
    await pause(3000);
    if (process.env.DEBUG_SOLO || process.env.CHECK_MOD) await page.screenshot({ path: output + '.png' });
    for (let i = 0; i < 2 && /ModSelectOverlay/.test(overlay); i++) {
        await page.keyboard.press(i === 0 ? 'F1' : 'Escape', { delay: 120 });
        await pause(5200);
    }
    if (/ModSelectOverlay/.test(overlay)) throw Error('Mod picker did not close');
    if (screen === 'SoloSongSelect') await page.keyboard.press('Enter', { delay: 100 });
    await waitFor('SoloPlayer', 100);
    await page.mouse.move(400, 300);
    // Schedule alternating keys in the page so host IPC latency cannot
    // accumulate into a backlog of late presses on a busy machine.
    await page.evaluate(() => {
        const canvas = document.getElementById('xc-canvas');
        window.testPresses = 0;
        const timer = setInterval(() => {
            const key = ++window.testPresses % 2 ? 'z' : 'x';
            const init = { code: 'Key' + key.toUpperCase(), key, bubbles: true, cancelable: true };
            canvas.dispatchEvent(new KeyboardEvent('keydown', init));
            setTimeout(() => canvas.dispatchEvent(new KeyboardEvent('keyup', init)), 28);
        }, 180);
        setTimeout(() => clearInterval(timer), 65000);
    });
    await pause(65000);
    presses = await page.evaluate(() => window.testPresses);
    log('presses', presses);
    if (process.env.DEBUG_SOLO) await page.screenshot({ path: output + '-end.png' });
    if (errors.length || !presses || items.filter(w => w.k === 'w' && w.scr === 'SoloPlayer' && w.play === 1).length < 4)
        throw Error('Incomplete solo run');
    completed = true;
} finally {
    writeFileSync(output, JSON.stringify({ build, completed, presses, errors, items }));
    await browser.close();
}
