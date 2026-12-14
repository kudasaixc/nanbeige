using System;

namespace osu.Web
{
    // Two fixed buffers per metric. Capture swaps them under the channel lock.
    // Only the reporting thread sorts the detached buffer, before its next capture.
    internal sealed class FrameTimes
    {
        private readonly float[] first = new float[8192];
        private readonly float[] second = new float[8192];
        private float[] active;
        private int count;

        public FrameTimes() => active = first;

        public void Add(double milliseconds)
        {
            if (count < active.Length)
                active[count] = (float)milliseconds;
            count++;
        }

        public Snapshot Capture()
        {
            var result = new Snapshot(active, count);
            active = active == first ? second : first;
            count = 0;
            return result;
        }

        internal readonly record struct Snapshot(float[] Values, int Count)
        {
            // Never report a quantile for a truncated window. Count still records
            // the actual number of samples if reporting was delayed.
            public bool TryGetPercentiles(out double p95, out double p99)
            {
                p95 = p99 = 0;
                if (Count == 0 || Count > Values.Length)
                    return false;

                Array.Sort(Values, 0, Count);
                p95 = Values[(Count * 95 - 1) / 100];
                p99 = Values[(Count * 99 - 1) / 100];
                return true;
            }
        }
    }
}
