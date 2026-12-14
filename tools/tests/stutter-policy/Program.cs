using System;
using osu.Web;
static void Check(bool value, string name) { if (!value) throw new Exception(name); }
Check(!StutterCapturePolicy.ShouldCapture(16.67,16.67,0,0), "smooth 60Hz must not capture, regardless of update CPU work");
Check(!StutterCapturePolicy.ShouldCapture(8.33,8.33,0,0), "smooth 120Hz");
Check(StutterCapturePolicy.ShouldCapture(33.33,16.67,0,0), "missed 60Hz refresh");
Check(StutterCapturePolicy.ShouldCapture(16.67,8.33,0,0), "missed 120Hz refresh");
Check(!StutterCapturePolicy.ShouldCapture(16.67,16.67,1,0), "one repeated frame is insufficient");
Check(StutterCapturePolicy.ShouldCapture(16.67,16.67,2,0), "capture while update remains stalled");
Check(StutterCapturePolicy.ShouldCapture(16.67,16.67,0,6), "capture update recovery");
Check(!StutterCapturePolicy.ShouldCapture(1500,16.67,2,6), "ignore background resumption");
Check(StutterCapturePolicy.IsSevere(200,16.67,0,0), "major deadline miss bypasses cooldown");
Check(StutterCapturePolicy.IsSevere(16.67,16.67,0,6), "major presentation stall bypasses cooldown");
Check(!StutterCapturePolicy.IsSevere(33.33,16.67,0,0), "ordinary misses remain sampled");
Console.WriteLine("PASS: 60/120Hz deadlines, repeat stalls, resumption, severe-stall priority");

var times = new FrameTimes();
Check(!times.Capture().TryGetPercentiles(out _, out _), "no samples");
for (int i = 100; i >= 1; i--) times.Add(i);
var full = times.Capture();
times.Add(0.125);
Check(full.Count == 100 && full.TryGetPercentiles(out double p95, out double p99) && p95 == 95 && p99 == 99,
    "detached window, nearest rank, unsorted input");
Check(times.Capture().TryGetPercentiles(out p95, out p99) && p95 == 0.125 && p99 == 0.125, "one sample");
for (int i = 0; i < 21; i++) times.Add(i);
Check(times.Capture().TryGetPercentiles(out p95, out p99) && p95 == 19 && p99 == 20, "fractional rank");
long before = GC.GetAllocatedBytesForCurrentThread();
for (int i = 0; i <= 8192; i++) times.Add(i);
var overflow = times.Capture();
Check(GC.GetAllocatedBytesForCurrentThread() == before, "recording and swapping must not allocate");
Check(overflow.Count == 8193 && !overflow.TryGetPercentiles(out _, out _), "ignore truncated quantiles");
times.Add(0);
Check(times.Capture().TryGetPercentiles(out p95, out p99) && p95 == 0 && p99 == 0, "reuse after overflow");
Console.WriteLine("PASS: frame time percentiles, buffer rotation, overflow, zero allocation recording");
