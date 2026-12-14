// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System;
using NUnit.Framework;
using osu.Framework.Timing;

namespace osu.Framework.Tests.Clocks
{
    [TestFixture]
    public class WebUpdatePacingTest
    {
        [TestCase(240, 240, 1, true)]
        [TestCase(360, 359, 0, true)]
        [TestCase(360, 360, 2.77, true)]
        [TestCase(360, 360, 2.78, false)]
        [TestCase(240, 360, 1, false)]
        [TestCase(360, 240, 1, false)]
        [TestCase(240, 144, 1, false)]
        [TestCase(200, 200, 1, false)]
        [TestCase(60, 60, 1, false)]
        [TestCase(240, 240, -1, false)]
        [TestCase(240, double.NaN, 1, false)]
        [TestCase(240, 240, double.NaN, false)]
        public void AutomaticPacingRequiresMatchingFreshHighRefresh(double target, double refresh, double elapsed, bool expected)
        {
            Assert.That(ThrottledFrameClock.MatchHighRefresh(1000 / target, 1000 / refresh, elapsed), Is.EqualTo(expected));
        }

        [TestCase(16.67, 1, 0.3)]
        [TestCase(3, 3, 0.3)]
        [TestCase(3, 4, 0.3)]
        [TestCase(3, 2, 0)]
        [TestCase(3, -1, 0.3)]
        public void IgnoreInvalidOrUnmatchedSamples(double refresh, double elapsed, double sleep)
        {
            Assert.That(ThrottledFrameClock.PhaseCorrection(3, refresh, elapsed, sleep), Is.Zero);
        }

        [TestCase(60)]
        [TestCase(144)]
        [TestCase(240)]
        [TestCase(360)]
        public void CorrectionIsBounded(int hz)
        {
            double period = 1000d / hz;
            for (int i = 0; i < 100; i++)
            {
                double elapsed = period * i / 100;
                double sleep = period / 20;
                double correction = ThrottledFrameClock.PhaseCorrection(period, period, elapsed, sleep);
                Assert.That(Math.Abs(correction), Is.LessThanOrEqualTo(period / 10));
                Assert.That(sleep + correction, Is.GreaterThanOrEqualTo(0));
            }
        }
    }
}
