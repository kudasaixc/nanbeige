// Pass newline-delimited SoloPlayer flight events on stdin. Each nonzero
// maximum represents one Update. This sensitivity model has no GPU, scheduler
// or input device. Sample 32 offsets against the observed callback intervals.
import { readFileSync } from 'node:fs';

const flights = new Map();
for (const line of readFileSync(0, 'utf8').trim().split('\n')) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.n !== 'flight' || event.scr !== 'SoloPlayer' || event.dropped) continue;
    if (!event.cols?.startsWith('offset,interval,drawWork,gcPause,gc0,gc1,tex,texQueue,maxUpdateWorkSinceDraw'))
        throw Error('Unsupported flight columns');
    const key = JSON.stringify([event.session ?? event.sid, event.at]);
    if (!flights.has(key)) flights.set(key, []);
    const parts = flights.get(key);
    if (parts[event.part]) throw Error('Duplicate part, provide a unique session index');
    parts[event.part] = event;
}

function simulate(costs, intervals, display, hz, wake, automatic) {
    const period = 1000 / hz;
    const eligible = automatic && period < 5 && Math.abs(display - period) <= period * 0.02;
    let calls = 0, submitted = 0, age = 0, startAge = 0, seconds = 0, paced = 0;
    for (let phase = 0; phase < 32; phase++) {
        const offset = display * phase / 32;
        // Events are ordered by the time at which they finish. Only the
        // latest completed Update may be consumed at each Draw callback.
        let t = -offset, error = 0, index = 0, nextDraw = 0, previousDraw = -display;
        let ready = false, drawIndex = 0, latestStart = 0, latestEnd = 0;
        while (drawIndex < intervals.length) {
            if (index >= 100000) throw Error('Invalid Update rate');
            const end = t + costs[index++ % costs.length];
            while (nextDraw < end && drawIndex < intervals.length) {
                calls++;
                if (ready) {
                    submitted++;
                    age += nextDraw - latestEnd;
                    startAge += nextDraw - latestStart;
                    ready = false;
                }
                previousDraw = nextDraw;
                nextDraw += intervals[drawIndex++];
            }
            ready = true;
            latestEnd = end;
            latestStart = t;
            const slack = period - (end - t);
            const planned = Math.max(0, slack + error);
            const sinceDraw = end - previousDraw;
            let wait = Math.floor(planned), correction = 0;
            if (eligible && planned > 0 && sinceDraw >= 0 && sinceDraw < period) {
                const ahead = sinceDraw + planned + 0.15 * period;
                correction = Math.max(-Math.min(planned, period / 10),
                    Math.min(period / 10, Math.round(ahead / period) * period - ahead));
                wait = Math.max(0, planned + correction);
                paced++;
            }
            const elapsed = wait + (wait > 0 ? wake : 0);
            t = end + elapsed;
            error = Math.max(-1000 / 30, error + slack + correction - elapsed);
        }
        seconds += nextDraw / 1000;
    }
    return { calls, submitted, age, startAge, seconds, paced };
}

const traces = [];
for (const parts of flights.values()) {
    if (!parts[0] || parts.filter(Boolean).length !== parts[0].parts || parts.length !== parts[0].parts) continue;
    const frames = parts.flatMap(part => part.frames);
    const intervals = frames.map(row => row[1]).filter(x => x > 0 && x < 1000);
    const costs = frames.map(row => row[8]).filter(x => x > 0 && x < 1000);
    if (intervals.length < 2 || !costs.length) continue;
    const display = [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)];
    const hz = Math.max(240, Math.min(360, Math.ceil(1000 / display)));
    traces.push({ costs, intervals, display, hz });
}
if (!traces.length) throw Error('No usable complete captures');
const round = value => Math.round(value * 1000) / 1000;
const result = [];
for (const wake of [0.08, 0.25, 0.5]) {
    const controls = traces.map(t => simulate(t.costs, t.intervals, t.display, t.hz, wake, false));
    const candidates = traces.map(t => simulate(t.costs, t.intervals, t.display, t.hz, wake, true));
    function summary(rows) {
        const sum = key => rows.reduce((total, row) => total + row[key], 0);
        const consumed = sum('submitted');
        return { consumedHz: round(consumed / sum('seconds')), emptyPct: round(100 * (1 - consumed / sum('calls'))),
            readyAgeMs: round(sum('age') / consumed), startAgeMs: round(sum('startAge') / consumed),
            paced: sum('paced') };
    }
    const deltas = candidates.map((row, i) => row.submitted - controls[i].submitted);
    result.push({ wakeMs: wake, captures: traces.length, legacy: summary(controls), auto: summary(candidates),
        improved: deltas.filter(n => n > 0).length, regressed: deltas.filter(n => n < 0).length,
        unchanged: deltas.filter(n => n === 0).length });
}
console.log(JSON.stringify(result, null, 2));
