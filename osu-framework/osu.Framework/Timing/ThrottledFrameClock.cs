// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System;
using System.Diagnostics;
using System.Threading;
using osu.Framework.Platform;
using osu.Framework.Platform.Linux.Native;
using osu.Framework.Platform.Windows.Native;
using osu.Framework.Platform.Web;

namespace osu.Framework.Timing
{
    /// <summary>
    /// A FrameClock which will limit the number of frames processed by adding Thread.Sleep calls on each ProcessFrame.
    /// </summary>
    public class ThrottledFrameClock : FramedClock, IDisposable
    {
        /// <summary>
        /// The target number of updates per second. Only used when <see cref="Throttling"/> is <c>true</c>.
        /// </summary>
        /// <remarks>
        /// A value of 0 is treated the same as "unlimited" or <see cref="double.MaxValue"/>.
        /// </remarks>
        public double MaximumUpdateHz = 1000.0;

        /// <summary>
        /// Whether throttling should be enabled. Defaults to <c>true</c>.
        /// </summary>
        public bool Throttling = true;

        /// <summary>
        /// The time spent in a Thread.Sleep state during the last frame.
        /// </summary>
        public double TimeSlept { get; private set; }

        private readonly INativeSleep? nativeSleep;

        internal ThrottledFrameClock()
        {
            if (RuntimeInfo.OS == RuntimeInfo.Platform.Windows)
                nativeSleep = new WindowsNativeSleep();
            else if (RuntimeInfo.IsUnix && !RuntimeInfo.IsBrowser && UnixNativeSleep.Available) // xc-osu!: Thread.Sleep is precise (Atomics.wait) on the web
                nativeSleep = new UnixNativeSleep();
        }

        public override void ProcessFrame()
        {
            Debug.Assert(MaximumUpdateHz >= 0);

            base.ProcessFrame();

            if (Throttling && MaximumUpdateHz > 0 && MaximumUpdateHz < double.MaxValue)
                throttle();
            else
                TimeSlept = 0;

            Debug.Assert(TimeSlept <= ElapsedFrameTime);
        }

        private double accumulatedSleepError;

        internal volatile string? WebPlayPacing;
        internal volatile uint PacedUpdates;

        // On lower refresh displays Update normally runs faster than rAF. Never
        // steer those clocks or a background tab towards a stale Draw timestamp.
        internal static bool MatchHighRefresh(double period, double rafPeriod, double sinceRaf)
            => period is > 0 and < 5 && sinceRaf >= 0 && sinceRaf < period &&
               Math.Abs(rafPeriod - period) <= period * 0.02;

        // Only steer a 1:1 clock. Ignore stale rAF timestamps, rate changes and
        // missed deadlines. Cap the correction so a single late rAF cannot stall Update.
        internal static double PhaseCorrection(double period, double rafPeriod, double sinceRaf, double planned)
        {
            if (planned <= 0 || sinceRaf < 0 || sinceRaf >= period || Math.Abs(rafPeriod - period) > period * 0.02)
                return 0;

            // Start slightly before the next refresh to leave headroom for Update jitter.
            double ahead = sinceRaf + planned + 0.15 * period;
            return Math.Clamp(Math.Round(ahead / period) * period - ahead, -Math.Min(planned, period / 10), period / 10);
        }

        private void throttle()
        {
            double period = 1000d / MaximumUpdateHz;
            double excessFrameTime = period - ElapsedFrameTime;

            double planned = Math.Max(0, excessFrameTime + accumulatedSleepError);
            string? mode = WebPlayPacing;
            bool precise = OperatingSystem.IsBrowser() && mode is ("fractional" or "phase");
            if (OperatingSystem.IsBrowser() && planned > 0 && (mode == "phase" || (mode == "auto" && period < 5)))
            {
                double rafPeriod = WebDrawWorker.EstimatedRafPeriodMs;
                double sinceRaf = Stopwatch.GetElapsedTime(WebDrawWorker.LastRafTimestamp).TotalMilliseconds;
                if (mode == "phase" || MatchHighRefresh(period, rafPeriod, sinceRaf))
                {
                    precise = true;
                    double correction = PhaseCorrection(period, rafPeriod, sinceRaf, planned);
                    planned += correction;
                    excessFrameTime += correction;
                    PacedUpdates++;
                }
            }

            TimeSlept = sleepAndUpdateCurrent(planned, precise);

            accumulatedSleepError += excessFrameTime - TimeSlept;

            // Never allow the sleep error to become too negative and induce too many catch-up frames
            accumulatedSleepError = Math.Max(-1000 / 30.0, accumulatedSleepError);
        }

        private double sleepAndUpdateCurrent(double milliseconds, bool precise)
        {
            // By returning here, in cases where the game is not keeping up, we don't yield.
            // Not 100% sure if we want to do this, but let's give it a try.
            if (milliseconds <= 0)
                return 0;

            double before = CurrentTime;

            if (precise)
                WebNative.xc_update_sleep(milliseconds);
            else
            {
                TimeSpan timeSpan = TimeSpan.FromMilliseconds(milliseconds);
                if (nativeSleep?.Sleep(timeSpan) != true)
                    Thread.Sleep(timeSpan);
            }

            return (CurrentTime = SourceTime) - before;
        }

        public void Dispose()
        {
            nativeSleep?.Dispose();
        }
    }
}
