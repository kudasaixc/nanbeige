// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System.Linq;
using NUnit.Framework;
using osu.Framework.Graphics;
using osu.Framework.Graphics.Shapes;
using osu.Framework.Timing;
using osuTK;

namespace osu.Framework.Tests.Transforms
{
    [TestFixture]
    public class TransformTrackerTest
    {
        [Test]
        public void TestRewindSharedGroup()
        {
            using var box = new Box { Clock = new FramedClock(new ManualClock()), RemoveCompletedTransforms = false };
            box.MoveToX(100, 100);
            box.MoveToY(200, 200);
            box.ApplyTransformsAt(200);
            Assert.That(box.Position, Is.EqualTo(new Vector2(100, 200)));
            box.ApplyTransformsAt(50);
            Assert.That(box.Position, Is.EqualTo(new Vector2(50, 50)));
            box.ApplyTransformsAt(150);
            Assert.That(box.Position, Is.EqualTo(new Vector2(100, 150)));

            box.ClearTransforms();
            box.MoveTo(new Vector2(1, 2), 100);
            box.FinishTransforms(targetMember: nameof(Drawable.Position));
            Assert.That(box.Position, Is.EqualTo(new Vector2(1, 2)));
            Assert.That(box.Transforms, Is.Empty);
        }

        [Test]
        public void TestSelectiveFinishKeepsLoopAndOrder()
        {
            using var box = new Box { Clock = new FramedClock(new ManualClock()) };
            box.MoveToX(10, 100);
            box.MoveToY(50, 100).Loop();
            using (box.BeginDelayedSequence(100))
                box.MoveToX(20, 100);

            box.FinishTransforms(targetMember: nameof(Drawable.X));
            Assert.That(box.X, Is.EqualTo(20));
            Assert.That(box.Y, Is.Zero);
            box.FinishTransforms();
            Assert.That(box.Transforms.Single().TargetMember, Is.EqualTo(nameof(Drawable.Y)));
        }

        [Test]
        public void TestNestedAbortDrainsPendingEventsInOrder()
        {
            using var box = new Box { Clock = new FramedClock(new ManualClock()) };
            string order = string.Empty;
            box.MoveToX(10, 100).OnAbort(_ =>
            {
                order += "A";
                box.MoveToX(30, 100);
                order += "D";
            });
            box.MoveToY(50, 100).OnAbort(_ => order += "B");
            box.MoveTo(Vector2.Zero, 100).OnAbort(_ => order += "C");

            box.ClearTransforms();
            Assert.That(order, Is.EqualTo("ABCD"));
            box.FinishTransforms();
            Assert.That(box.X, Is.EqualTo(30));
        }

        [Test]
        public void TestCompletionCanScheduleOnSameTracker()
        {
            using var box = new Box { Clock = new FramedClock(new ManualClock()) };
            int completed = 0;
            box.MoveToX(10, 100).OnComplete(d =>
            {
                completed++;
                d.MoveToX(30, 100);
            });
            using (box.BeginDelayedSequence(100))
                box.MoveToX(20, 100).OnComplete(_ => completed++);

            box.FinishTransforms();
            Assert.That(completed, Is.EqualTo(2));
            Assert.That(box.X, Is.EqualTo(20));
            Assert.That(box.Transforms.Count(), Is.EqualTo(1));
            box.FinishTransforms();
            Assert.That(box.X, Is.EqualTo(30));
        }
    }
}
