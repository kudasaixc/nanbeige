// Each file must contain one uninterrupted SoloPlayer visit. Restrict both
// builds to the same number of full, active gameplay windows after entry.
import { readFileSync } from 'node:fs';
import { frameTimeWindows, summarise } from '../frame-windows.mjs';

const runs = process.argv.slice(2).map(file => {
    const { build, completed, presses, errors, items } = JSON.parse(readFileSync(file, 'utf8'));
    const entries = items.filter(e => e.n === 'screen' && e.to === 'SoloPlayer');
    if (!build || !completed || !presses || errors.length || entries.length !== 1) throw Error('Invalid solo run in ' + file);
    const windows = items.filter(e => e.k === 'w' && e.scr === 'SoloPlayer' && e.play === 1 &&
        !e.js?.hidden && e.at - e.dur >= entries[0].at);
    return { build, presses, windows };
});
const n = Math.min(...runs.map(run => run.windows.length));
if (!runs.length || n < 4) throw Error('Expected at least four complete active windows per run');
console.log(JSON.stringify(runs.map(({ build, presses, windows }) => {
    const sample = windows.slice(0, n);
    return { build, presses, ...summarise(sample), frameTimeWindowsMs: frameTimeWindows(sample) };
}), null, 2));
