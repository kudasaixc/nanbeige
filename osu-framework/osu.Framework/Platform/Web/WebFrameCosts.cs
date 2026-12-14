using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;

namespace osu.Framework.Platform.Web
{
    /// <summary>Opt-in local profiling. No drawable references or per-frame trace storage.</summary>
    public static class WebFrameCosts
    {
        public static readonly bool Enabled = OperatingSystem.IsBrowser() && Environment.GetEnvironmentVariable("XC_COST_PROBE") == "1";

        public static readonly Timer Layout = new Timer();
        public static readonly Timer Decode = new Timer();
        public static readonly Timer TextureUpload = new Timer();
        public static readonly Timer UploadQueue = new Timer();
        public static readonly Timer Gpu = new Timer();

        public sealed class Timer
        {
            private long ticks;
            private int count;

            internal void Record(long elapsed)
            {
                Interlocked.Add(ref ticks, elapsed);
                Interlocked.Increment(ref count);
            }

            public double TakeMilliseconds(out int samples)
            {
                samples = Interlocked.Exchange(ref count, 0);
                return Interlocked.Exchange(ref ticks, 0) * 1000.0 / Stopwatch.Frequency;
            }
        }

        [DllImport("xcweb")]
        private static extern double xc_gpu_timer(int begin);

        private static int untilSample;

        internal static bool BeginSample()
        {
            if (!Enabled || --untilSample > 0) return false;

            untilSample = 30;
            double ns = xc_gpu_timer(1);
            if (ns > 0)
                Gpu.Record((long)(ns * Stopwatch.Frequency / 1e9));
            return true;
        }

        internal static void EndSample() => xc_gpu_timer(0);
    }
}
