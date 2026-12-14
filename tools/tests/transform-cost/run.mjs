// Run against a local build served by tools/serve.py. Each iteration gets a fresh page.
import { chromium, webkit } from 'playwright';

const urls = process.argv.slice(2);
if (!urls.length) throw Error('Expected at least one benchmark URL');
const engine = process.env.BROWSER || 'chromium';
const browser = await ({ chromium, webkit })[engine].launch();
console.log(engine, browser.version());
try {
    for (const url of urls) {
        const page = await browser.newPage();
        const errors = [];
        console.log(url);
        page.on('console', line => console.log(line.text()));
        page.on('pageerror', error => errors.push(error.message));
        await page.goto(url);
        await page.waitForFunction(() => 'exit' in document.body.dataset, undefined, { timeout: 90000 });
        const exit = await page.evaluate(() => document.body.dataset.exit);
        await page.close();
        if (exit !== '0' || errors.length) throw Error('Benchmark failed ' + errors.join(', '));
    }
} finally {
    await browser.close();
}
