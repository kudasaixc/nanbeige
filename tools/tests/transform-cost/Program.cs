using System.Diagnostics;
using System.Runtime.CompilerServices;
using osu.Framework.Audio;
using osu.Framework.Graphics;
using osu.Framework.Graphics.Colour;
using osu.Framework.Timing;
using osuTK;
using osuTK.Graphics;

Console.WriteLine($"Dynamic code compiled = {RuntimeFeature.IsDynamicCodeCompiled}");
const int count = 256;
const int frames = 128;
for (int pass = 0; pass < 6; pass++)
{
    var time = new ManualClock();
    var clock = new FramedClock(time);
    var nodes = Enumerable.Range(0, count).Select(_ => new Node { Clock = clock }).ToArray();
    void Measure(string name, int operations, Action action)
    {
        long bytes = GC.GetAllocatedBytesForCurrentThread();
        long start = Stopwatch.GetTimestamp();
        action();
        double us = Stopwatch.GetElapsedTime(start).TotalMicroseconds;
        bytes = GC.GetAllocatedBytesForCurrentThread() - bytes;
        if (pass > 0) Console.WriteLine($"{name} {us / operations:F3} us {bytes / (double)operations:F2} B");
    }

    void Animate()
    {
        foreach (var node in nodes)
        {
            node.MoveTo(new Vector2(128, -256), frames);
            node.FadeOut(frames);
            node.ScaleTo(2, frames);
        }
    }

    void Tick()
    {
        for (int i = 0; i < frames; i++)
        {
            time.CurrentTime++;
            clock.ProcessFrame();
            foreach (var node in nodes)
                node.Tick();
        }
    }

    Measure("setup", count, Animate);
    Measure("active", count * frames, Tick);
    Measure("idle", count * frames, Tick);
    foreach (var node in nodes)
    {
        if (node.Position != new Vector2(128, -256) || node.Alpha != 0 || node.Scale != new Vector2(2) || node.Transforms.Any())
            throw new Exception("Unexpected animation end");
        node.Position = Vector2.Zero;
        node.Alpha = 1;
        node.Scale = Vector2.One;
    }

    Animate();
    Measure("finish", count, () =>
    {
        foreach (var node in nodes)
            node.FinishTransforms();
    });

    foreach (var node in nodes)
    {
        if (node.Position != new Vector2(128, -256) || node.Alpha != 0 || node.Scale != new Vector2(2) || node.Transforms.Any())
            throw new Exception("Unexpected forced animation end");
        node.Dispose();
    }

    var voices = Enumerable.Range(0, count).Select(_ => new Voice()).ToArray();
    Measure("audio-idle", count * frames, () =>
    {
        for (int i = 0; i < frames; i++)
            foreach (var voice in voices)
                voice.Update();
    });
    foreach (var voice in voices)
    {
        voice.Dispose();
        voice.Update();
        if (!voice.IsDisposed) throw new Exception("Pending audio task skipped");
    }
}

// Exercise the browser path independently of timings, including grouped properties
// and a derived type shadowing a standard property.
var timer = new ManualClock();
var checkClock = new FramedClock(timer);
using var sample = new Node { Clock = checkClock };
using var derived = new CustomNode { Clock = checkClock };
derived.FadeTo(0.5f, 100);
sample.MoveToX(80, 100);
sample.MoveToY(50, 100);
sample.ResizeWidthTo(120, 100);
sample.ResizeHeightTo(60, 100);
sample.RotateTo(180, 100);
sample.FadeColour(Color4.Red, 100);
sample.FadeOut(100);
sample.ScaleTo(2, 100);
timer.CurrentTime = 50;
checkClock.ProcessFrame();
sample.Tick();
derived.Tick();
if (sample.Position != new Vector2(40, 25) || sample.Size != new Vector2(60, 30) ||
    sample.Rotation != 90 || sample.Alpha != 0.5f || sample.Scale != new Vector2(1.5f) ||
    derived.Alpha != 0.25f || ((Drawable)derived).Alpha != 1)
    throw new Exception("Unexpected halfway values or hidden property");
sample.FinishTransforms();
if (!sample.Colour.Equals((ColourInfo)Color4.Red)) throw new Exception("Incorrect colour");
sample.ResizeTo(new Vector2(2, 4), 100);
sample.MoveTo(new Vector2(0, 10), 100);
timer.CurrentTime += 50;
checkClock.ProcessFrame();
sample.Tick();
if (sample.Size != new Vector2(61, 32) || sample.Position != new Vector2(40, 30))
    throw new Exception("Unexpected grouped vector interpolation");
Console.WriteLine("Checks passed");

partial class Node : Drawable
{
    public void Tick() => UpdateTransforms();
}

partial class CustomNode : Node
{
    public new float Alpha { get; set; }
}

class Voice : AudioComponent { }
