// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using osu.Game.Rulesets.Difficulty.Preprocessing;
using osu.Game.Rulesets.Difficulty.Utils;
using osu.Game.Rulesets.Mods;

namespace osu.Game.Rulesets.Difficulty.Skills
{
    public abstract class HarmonicSkill : Skill
    {
        /// <summary>
        /// The sum of object weights, calculated during summation.
        /// Required for any calculations which need to normalise difficulty value.
        /// </summary>
        protected double ObjectWeightSum;

        /// <summary>
        /// Scaling factor applied as HarmonicScale / (1 + index) during weight calculations.
        /// A higher value will increase the influence of the hardest object difficulties during summation.
        /// </summary>
        protected virtual double HarmonicScale => 1.0;

        /// <summary>
        /// Exponent that controls the rate of which decay increases as the index increases.
        /// Values closer to 1 decay faster whilst lower values give more weight to lower object difficulties.
        /// </summary>
        protected virtual double DecayExponent => 0.9;

        protected HarmonicSkill(Mod[] mods)
            : base(mods)
        {
        }

        /// <summary>
        /// Returns the difficulty value of the current <see cref="DifficultyHitObject"/>. This value is calculated with or without respect to previous objects.
        /// </summary>
        protected abstract double ObjectDifficultyOf(DifficultyHitObject current);

        protected sealed override double ProcessInternal(DifficultyHitObject current)
            => ObjectDifficultyOf(current);

        /// <summary>
        /// Transforms the object difficulties specifically for final difficulty summation.
        /// This can be used to decrease weight of certain objects based on a skill-specific criteria.
        /// </summary>
        protected virtual List<double> GetTransformedDifficulties(List<double> difficulties) => difficulties;

        private readonly List<double> sortedDifficultiesBuffer = new List<double>();
        private readonly List<double> weightCache = new List<double>();

        public override double DifficultyValue()
        {
            ObjectWeightSum = 0;

            if (ObjectDifficulties.Count == 0)
                return 0;

            List<double> difficulties = GetTransformedDifficulties(ObjectDifficulties);

            // Objects with 0 difficulty are excluded to avoid worst-case time complexity of the following sort (e.g. /b/2351871).
            // These objects will not contribute to the difficulty.
            sortedDifficultiesBuffer.Clear();
            for (int i = 0; i < difficulties.Count; i++)
            {
                double v = difficulties[i];
                if (v > 0)
                    sortedDifficultiesBuffer.Add(v);
            }

            int count = sortedDifficultiesBuffer.Count;
            if (count == 0)
                return 0;

            DiffUtils.SortDescending(CollectionsMarshal.AsSpan(sortedDifficultiesBuffer));

            double harmonicScale = HarmonicScale;
            double decayExponent = DecayExponent;
            while (weightCache.Count < count)
            {
                int idx = weightCache.Count;
                double hs = harmonicScale / (1 + idx);
                weightCache.Add((1 + hs) / (DiffUtils.Pow(idx, decayExponent) + 1 + hs));
            }

            double difficulty = 0;
            for (int index = 0; index < count; index++)
            {
                double weight = weightCache[index];
                ObjectWeightSum += weight;
                difficulty += sortedDifficultiesBuffer[index] * weight;
            }

            return difficulty;
        }

        /// <summary>
        /// Calculates the number of object difficulties weighted against the top object difficulty.
        /// </summary>
        public virtual double CountTopWeightedObjectDifficulties(double difficultyValue)
        {
            if (ObjectDifficulties.Count == 0)
                return 0.0;

            if (ObjectWeightSum == 0)
                return 0.0;

            double consistentTopObject = difficultyValue / ObjectWeightSum; // What would the top difficulty be if all object difficulties were identical

            if (consistentTopObject == 0)
                return 0;

            double sum = 0;
            for (int i = 0; i < ObjectDifficulties.Count; i++)
                sum += DiffUtils.Logistic(ObjectDifficulties[i] / consistentTopObject, 0.88, 10, 1.1);
            return sum;
        }

        public static double DifficultyToPerformance(double difficulty) => 4.0 * DiffUtils.Pow(difficulty, 3);
    }
}
