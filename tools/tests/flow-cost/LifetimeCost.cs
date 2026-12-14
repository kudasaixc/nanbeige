using System.Diagnostics;
using osu.Framework.Graphics.Performance;

static class LifetimeCost
{
    public static void Run()
    {
        foreach (int count in new[] { 8, 1312, 10000 })
        {
            long ticks = 0, bytes = 0;
            long registration = 0;
            int iterations = 150000 / count;
            for (int pass = -3; pass < iterations; pass++)
            {
                var manager = new LifetimeEntryManager();
                var entries = new LifetimeEntry[count];
                int alive = 0;
                manager.EntryBecameAlive += _ => alive++;
                manager.EntryBecameDead += _ => alive--;
                for (int i = 0; i < count; ++i)
                    entries[i] = new LifetimeEntry { LifetimeStart = i / 2, LifetimeEnd = i / 2 + 3 };
                long before = GC.GetAllocatedBytesForCurrentThread();
                foreach (var e in entries) manager.AddEntry(e);
                if (pass >= 0) registration += GC.GetAllocatedBytesForCurrentThread() - before;
                long startBytes = GC.GetAllocatedBytesForCurrentThread();
                long start = Stopwatch.GetTimestamp();
                manager.Update(-1);
                if (pass >= 0)
                {
                    ticks += Stopwatch.GetTimestamp() - start;
                    bytes += GC.GetAllocatedBytesForCurrentThread() - startBytes;
                }
                if (alive != 0) throw new Exception();
                if (pass >= 0) continue;
                manager.Update(1);
                if (alive != 4) throw new Exception();
                entries[6].LifetimeStart = 0;
                manager.Update(1);
                if (alive != 5) throw new Exception();
                manager.Update(count);
                if (alive != 0) throw new Exception();
                manager.Update(1);
                if (alive != 5) throw new Exception();
                manager.ClearEntries();
                if (alive != 0) throw new Exception();
            }
            Console.WriteLine($"{count} entries: {ticks * 1e6 / Stopwatch.Frequency / iterations:F2} us, {bytes / iterations} B, registration {registration / iterations} B");
        }
    }
}
