export const round = value => Math.round(value * 1000) / 1000;

// Keep nearest-rank percentiles associated with their own sampling window.
// Neither the mean nor the median of window percentiles is a pooled percentile.
export function frameTimeWindows(windows) {
    return windows.map(({ dur, th: { draw, update } }) => {
        function times(thread, key) {
            const n = thread[key + 'N'];
            const p95 = thread[key + 'P95'];
            const p99 = thread[key + 'P99'];
            if (!n || n > 8192) return null;
            if (!(p95 >= 0 && p99 >= p95 && Number.isFinite(p99))) throw Error('Invalid percentile: ' + key);
            return { n, p95, p99 };
        }
        return {
            durationMs: dur, pacing: update.pacing, paced: update.paced, targetHz: update.targetHz,
            updateMiBPerSecond: Number.isFinite(update.am) && dur > 0 ? round(update.am * 1000 / dur) : null,
            updateInterval: times(update, 'interval'), updateWork: times(update, 'work'),
            drawInterval: times(draw, 'interval'), drawWork: times(draw, 'work'),
            submissionInterval: times(draw, 'submit'), readyAge: times(draw, 'readyAge'),
        };
    });
}

export function summarise(windows) {
    if (!windows.length) throw Error('No complete gameplay windows');
    const sum = fn => windows.reduce((n, w) => n + fn(w), 0);
    const seconds = sum(w => w.dur) / 1000;
    const updates = sum(w => w.th.update.n);
    if (windows.some(w => !Number.isFinite(w.th.update.am) || w.th.update.am < 0 || !(w.dur > 0)))
        throw Error('Missing allocation measurement or duration');
    const mib = sum(w => w.th.update.am);
    const submissions = sum(w => w.th.draw.submitted);
    const produced = sum(w => w.th.draw.produced);
    const consumed = sum(w => w.th.draw.consumed);
    const calls = sum(w => w.th.draw.n);
    const empty = sum(w => w.th.draw.empty);
    const drawMs = sum(w => w.th.draw.ws);
    const audioMs = sum(w => w.th.audio.ws);
    // Telemetry.cs stores inclusive upper bounds and removes trailing zeroes.
    // Bucket 14 ends at 17 ms, bucket 20 at 100 ms. Draw intervals over
    // 1 second are logged separately as resumes and excluded from ih.
    const count = (hist, start = 0) => hist.slice(start).reduce((a, b) => a + b, 0);
    const drawIntervals = sum(w => count(w.th.draw.ih));
    if (!Number.isFinite(updates + mib + submissions + produced + consumed + calls + empty + drawMs + audioMs + seconds) ||
        !updates || !drawIntervals || !seconds) throw Error('Missing gameplay counters');
    // Swap and the end-of-callback observer can fall across a window boundary.
    if (windows.some(w => w.th.draw.pres + w.th.draw.empty !== w.th.draw.n)) throw Error('Inconsistent Draw counters');
    return {
        windows: windows.length, seconds: round(seconds), updates,
        updateMs: round(sum(w => w.th.update.ws) / updates),
        updateOver17MsPct: round(100 * sum(w => count(w.th.update.wh, 15)) / updates),
        updateMiBPerSecond: round(mib / seconds),
        updateWindowsBelow1MiBPerSecond: windows.filter(w => w.th.update.am * 1000 < w.dur).length,
        updateBytesPerCall: Math.round(mib * 1048576 / updates),
        audioWorkMsPerSecond: round(audioMs / seconds),
        producedPerSecond: round(produced / seconds),
        drawCallsPerSecond: round(calls / seconds),
        drawEmptyPerSecond: round(empty / seconds),
        drawEmptyPct: round(100 * empty / calls),
        drawLatePct: round(100 * sum(w => w.th.draw.late) / calls),
        drawWorkMsPerSecond: round(drawMs / seconds),
        consumedPerSecond: round(consumed / seconds),
        submittedPerSecond: round(submissions / seconds),
        drawOver100MsPct: round(100 * sum(w => count(w.th.draw.ih, 21)) / drawIntervals),
        drawResumes: sum(w => w.th.draw.resume || 0),
        periodMs: [...new Set(windows.map(w => w.per))],
    };
}
