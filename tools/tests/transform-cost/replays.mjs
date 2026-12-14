// Compare local tools/perfbench.mjs --bench short reports without crossing phase
// boundaries. Input is a sequence of label/path pairs, in measurement order.
import { readFileSync } from 'node:fs';
import { frameTimeWindows, round, summarise } from '../frame-windows.mjs';

const args = process.argv.slice(2);
if (!args.length || args.length % 2) throw Error('Expected pairs of version and perfbench JSON path');
const phases = ['play-default', 'play-classic'];
const runs = [];
const byVersion = new Map();
const centreByVersion = new Map();

for (let i = 0; i < args.length; i += 2) {
    const label = args[i];
    for (const group of [byVersion, centreByVersion])
        if (!group.has(label)) group.set(label, Object.fromEntries(phases.map(p => [p, []])));
    const report = JSON.parse(readFileSync(args[i + 1], 'utf8'));
    for (const { summary, raw } of report.results) {
        if (!summary.done || raw.marks.at(-1)?.phase !== 'done' || summary.errors.length)
            throw Error('Incomplete replay or JavaScript error');
        const run = { label, centre: {} };
        for (const phase of phases) {
            const index = raw.marks.findIndex(m => m.phase === phase);
            if (index < 0) throw Error('Missing phase ' + phase);
            const start = raw.marks[index].at;
            const end = raw.marks[index + 1].at;
            const windows = raw.items.filter(w => w.k === 'w' && w.scr === 'ReplayPlayer' &&
                w.at - w.dur >= start && w.at <= end);
            run[phase] = { ...summarise(windows), frameTimeWindowsMs: frameTimeWindows(windows) };
            byVersion.get(label)[phase].push(...windows);
            // Sensitivity check for loading and exit costs. Use just the single
            // ten-second window centred closest to the midpoint of each phase.
            const distance = w => Math.abs(w.at - w.dur / 2 - (start + end) / 2);
            const middle = windows.reduce((a, b) => distance(a) <= distance(b) ? a : b);
            run.centre[phase] = { startSeconds: round((middle.at - middle.dur - start) / 1000), ...summarise([middle]) };
            centreByVersion.get(label)[phase].push(middle);
        }
        runs.push(run);
    }
}

const aggregate = group => Object.fromEntries([...group].map(([label, windows]) => [
    label, Object.fromEntries(phases.map(phase => [phase, summarise(windows[phase])])),
]));
console.log(JSON.stringify({ runs, totals: aggregate(byVersion), centre: aggregate(centreByVersion) }, null, 2));
