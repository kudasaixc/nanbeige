using System.Diagnostics;
using System.Reflection;
using osu.Framework.Graphics;
using osu.Framework.Graphics.Containers;
using osu.Framework.Graphics.Rendering;
using osu.Framework.Graphics.Rendering.Dummy;
using osuTK;

if (args.Contains("lifetime")) { LifetimeCost.Run(); return; }
if (args.Contains("renderer"))
{
    var renderer = new DummyRenderer();
    const BindingFlags flags = BindingFlags.Instance | BindingFlags.NonPublic;
    var begin = typeof(Renderer).GetMethod("BeginFrame", flags)!.CreateDelegate<Action<Vector2>>(renderer);
    var finish = typeof(Renderer).GetMethod("FinishFrame", flags)!.CreateDelegate<Action>(renderer);
    for (int pass = 0; pass < 2; pass++)
    {
        long bytes = GC.GetAllocatedBytesForCurrentThread();
        for (int i = 0; i < 10000; i++)
        {
            begin(new Vector2(1280, 720));
            finish();
        }
        if (pass == 1) Console.WriteLine($"{(GC.GetAllocatedBytesForCurrentThread() - bytes) / 10000.0:F2} B/frame");
    }
    return;
}

// Exercise real FillFlow layout without starting a game host or depending on frame timing.
foreach (int count in new[] { 4, 50, 200 })
{
    using var flow = new CardFlow { Size = new Vector2(1300, 900), Spacing = new Vector2(10) };
    for (int i = 0; i < count; ++i)
        flow.Add(new Card { Anchor = Anchor.TopCentre, Origin = Anchor.TopCentre, Size = new Vector2(400, 100) });

    var layout = typeof(FlowContainer<Drawable>).GetMethod("performLayout", BindingFlags.NonPublic | BindingFlags.Instance)!
        .CreateDelegate<Action>(flow);
    void Run(int n)
    {
        for (int i = 0; i < n; ++i)
        {
            flow.MaximumSize = new Vector2(i % 2 == 0 ? 1300 : 900, 900);
            layout();
        }
    }

    Run(1000);
    int iterations = 200000 / count;
    flow.Orders = 0;
    long bytes = GC.GetAllocatedBytesForCurrentThread();
    long start = Stopwatch.GetTimestamp();
    Run(iterations);
    double us = Stopwatch.GetElapsedTime(start).TotalMicroseconds / iterations;
    bytes = (GC.GetAllocatedBytesForCurrentThread() - bytes) / iterations;
    Console.WriteLine($"{count} cards: {us:F2} us/layout, {bytes} B/layout, {flow.Orders / iterations} orders/layout");
    foreach (var (child, i) in flow.FlowingChildren.Select((child, i) => (child, i)))
        if (child.Position != new Vector2(i % 2 == 0 ? -205 : 205, i / 2 * 110))
            throw new Exception($"unexpected card {i} at {child.Position}");
}

partial class CardFlow : FillFlowContainer
{
    public int Orders;
    protected override int Compare(Drawable x, Drawable y) => CompareReverseChildID(x, y);

    // In the absence of a game clock all children are active.
    public override IEnumerable<Drawable> FlowingChildren
    {
        get
        {
            Orders++;
            return Children.Where(c => c.IsPresent).OrderBy(GetLayoutPosition).ThenBy(c => c.Depth);
        }
    }
}

partial class Card : Drawable
{
    public override osu.Framework.Graphics.Primitives.RectangleF BoundingBox => DrawRectangle;
}
