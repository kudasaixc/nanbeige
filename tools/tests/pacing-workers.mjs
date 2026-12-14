// Test timer behaviour on the machine running Node. Both workers really wait.
// Draw deadlines and Update load are synthetic. No browser, GPU or game code.
import { Worker, isMainThread } from 'node:worker_threads';
import { availableParallelism } from 'node:os';

function drawWorker() {
    const shared = new Int32Array(require('node:worker_threads').workerData);
    const now = () => Math.round(performance.now() * 1000);
    Atomics.store(shared, 0, 1);
    Atomics.notify(shared, 0);
    for (;;) {
        while (Atomics.load(shared, 0) === 1) Atomics.wait(shared, 0, 1);
        if (Atomics.load(shared, 0) === -1) return;
        const period = 1000000 / Atomics.load(shared, 1);
        const first = now(), until = first + 2500000;
        let calls = 0, empty = 0, last = 0, previous = 0;
        for (let deadline = first; deadline < until; deadline += period) {
            const wait = deadline - now();
            if (wait > 0) Atomics.wait(shared, 9, 0, wait / 1000);
            const t = now();
            Atomics.store(shared, 2, t);
            const ready = Atomics.load(shared, 3);
            if (ready === last) empty++;
            else {
                if (previous) shared[10 + calls - empty - 1] = t - previous;
                previous = t;
                last = ready;
            }
            calls++;
            // A late worker skips deadlines, like a browser skipping callbacks.
            if (t >= deadline + period) deadline += Math.floor((t - deadline) / period) * period;
        }
        Atomics.store(shared, 4, calls);
        Atomics.store(shared, 5, empty);
        Atomics.store(shared, 0, 1);
        Atomics.notify(shared, 0);
    }
}

if (isMainThread) {
    const shared = new Int32Array(new SharedArrayBuffer(4096));
    const worker = new Worker('(' + drawWorker.toString() + ')()', { eval: true, execArgv: [], workerData: shared.buffer });
    const check = () => {
        if (Atomics.wait(shared, 0, 0, 5000) === 'timed-out') throw Error('Draw did not start');
    };
    try {
        check();
        const results = [];
        for (const hz of [240, 360]) {
            for (const mode of ['legacy', 'auto', 'auto', 'legacy']) {
                const period = 1000 / hz;
                let debt = 0, ticks = 0, paced = 0;
                Atomics.store(shared, 1, hz);
                Atomics.store(shared, 2, 0);
                Atomics.store(shared, 3, 0);
                Atomics.store(shared, 0, 2);
                Atomics.notify(shared, 0);
                const start = performance.now();
                while (Atomics.load(shared, 0) === 2) {
                    const before = performance.now();
                    if (before - start > 5000) throw Error('Draw did not finish');
                    // Vary Update cost without busy-waiting on shared hosts.
                    Atomics.wait(shared, 8, 0, (ticks % 20 === 0 ? 1.1 : 0.53) * period);
                    Atomics.store(shared, 3, ++ticks);
                    const done = performance.now();
                    const slack = period - (done - before);
                    const planned = Math.max(0, slack + debt);
                    const sinceDraw = done - Atomics.load(shared, 2) / 1000;
                    let wait = Math.floor(planned), shift = 0;
                    if (mode === 'auto' && planned > 0 && sinceDraw >= 0 && sinceDraw < period) {
                        const ahead = sinceDraw + planned + 0.15 * period;
                        shift = Math.max(-Math.min(planned, period / 10),
                            Math.min(period / 10, Math.round(ahead / period) * period - ahead));
                        wait = planned + shift;
                        paced++;
                    }
                    if (wait > 0) Atomics.wait(shared, 8, 0, wait);
                    debt = Math.max(-1000 / 30, debt + slack + shift - (performance.now() - done));
                }
                const calls = shared[4], empty = shared[5];
                const gaps = [...shared.slice(10, 10 + Math.max(0, calls - empty - 1))].sort((a, b) => a - b);
                const pct = p => gaps[Math.ceil(p * gaps.length) - 1] / 1000;
                results.push({ hz, mode, calls, empty, ticks, paced, p95: pct(0.95), p99: pct(0.99) });
            }
        }
        console.log(JSON.stringify({ logical: availableParallelism(), results }));
    } finally {
        Atomics.store(shared, 0, -1);
        Atomics.notify(shared, 0);
        await worker.terminate();
    }
}
