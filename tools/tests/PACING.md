# Measuring browser gameplay

Use the same browser, runtime, CPU affinity, viewport, rendering settings and map for both releases. Run one browser at a time. Keep raw reports and screenshots local. All commands below run from the client root with Python 3, Node 22, Playwright installed in `tools` and .NET 10.

## Local checks

```sh
dotnet run --project tools/tests/stutter-policy -c Release
dotnet test osu-framework/osu.Framework.Tests -c Release --filter 'FullyQualifiedName~WebUpdatePacingTest|FullyQualifiedName~TransformTrackerTest'
node tools/tests/pacing-workers.mjs
```

The two-worker test uses actual timed waits and synthetic deadlines at 240 and 360 Hz. The simulated producer varies its load every twentieth tick. Each frequency uses the order legacy, auto, auto, legacy. This test measures scheduling behaviour only. To model recorded timing instead, pipe newline-delimited complete SoloPlayer flight events into `node tools/tests/pacing-compare.mjs`. Replace session identifiers with unique local indices in the `session` field. Captures around stalls overrepresent slow frames.

## Local game runs

Serve a published build with `python3 tools/serve.py path/to/wwwroot 8813`. Use a second terminal for the tests. Repeat with the next build and distinct output names. On Linux, prefix a command with `taskset -c 0-3` to restrict the browser and its workers to four logical processors if the host permits this affinity.

```sh
node tools/perfbench.mjs http://127.0.0.1:8813 --bench short --same-origin --out replay-a.json
python3 tools/tests/solo/chart.py steady.osz
node tools/tests/solo/play.mjs http://127.0.0.1:8813 steady.osz solo-a.json
```

`CHROMIUM_PATH` can pin the executable used by perfbench. The replay runs both default and classic skins. The separate solo run imports a generated map, selects No Fail and sends keyboard and mouse input through the game in a fresh offline browser context. No Fail keeps delayed input from cutting the run short. Use the same modifier on both builds. Set `CHECK_MOD=1` for a screenshot of the mod picker. Set `DEBUG_SOLO=1` for screenshots and verbose logging. Keep the same setting for both runs.

```sh
node tools/tests/transform-cost/replays.mjs A replay-a.json B replay-b.json
node tools/tests/solo/compare.mjs solo-a.json solo-b.json
```

The reports use complete gameplay windows. Solo comparisons require at least four active windows after entering SoloPlayer on each build. Discard incomplete runs and report any retries. The allocation counter must be present in every window. The count of windows below 1 MiB/s uses the unrounded measurement and excludes values equal to the threshold. Compare allocated bytes per Update alongside MiB per second, since a slower simulation can allocate less per second. Software rendering can saturate the CPU even on a small canvas. A high-refresh comparison requires hardware acceleration and recorded pacing activity.

## On a high-refresh display

Leave the Update limit automatic. Run the same chart with `?updatepacing=legacy` and with the default settings, alternating order between repetitions. Explicit launcher limits retain the previous behaviour unless a comparison mode is requested. The automatic correction needs a fresh matching Draw clock within 2% and an Update period below 5 ms.

With telemetry enabled, inspect `th.update.pacing`, `targetHz` and `paced`. A zero value of `paced` means that no automatic wait was adjusted in that window. Compare `th.draw.empty / th.draw.n`, submissions per second and the following times in milliseconds.

| Prefix | Sample |
| --- | --- |
| `interval` | Gap between thread callbacks |
| `work` | Thread work duration |
| `submit` | Time between two successful Swap returns, including intervening empty callbacks |
| `readyAge` | Time from completing a draw node to starting Draw |

Each prefix has a sample count `N` and nearest-rank `P95` and `P99` values per window. Counts above 8192 omit both percentiles. Report the individual windows or label a summary as the median of window percentiles. A Swap return cannot confirm presentation by the compositor or measure input latency.
