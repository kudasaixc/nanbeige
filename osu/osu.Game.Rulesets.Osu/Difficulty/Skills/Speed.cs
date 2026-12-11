// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System.Collections.Generic;
using System.Linq;
using osu.Game.Rulesets.Difficulty.Preprocessing;
using osu.Game.Rulesets.Difficulty.Skills;
using osu.Game.Rulesets.Difficulty.Utils;
using osu.Game.Rulesets.Mods;
using osu.Game.Rulesets.Osu.Difficulty.Evaluators.Speed;
using osu.Game.Rulesets.Osu.Difficulty.Preprocessing;
using osu.Game.Rulesets.Osu.Mods;
using osu.Game.Rulesets.Osu.Objects;

namespace osu.Game.Rulesets.Osu.Difficulty.Skills
{
    /// <summary>
    /// Represents the skill required to press keys with regards to keeping up with the speed at which objects need to be hit.
    /// </summary>
    public class Speed : HarmonicSkill
    {
        private readonly List<double> sliderStrains = new List<double>();
        private readonly bool hasRelax;
        private readonly bool hasAutopilot;

        private double currentStrain;

        protected override double HarmonicScale => 20;
        protected override double DecayExponent => 0.9;

        public Speed(Mod[] mods)
            : base(mods)
        {
            foreach (Mod mod in mods)
            {
                if (mod is OsuModRelax)
                    hasRelax = true;
                else if (mod is OsuModAutopilot)
                    hasAutopilot = true;
            }
        }

        private double strainDecay(double ms) => DiffUtils.Pow(0.3, ms / 1000);

        protected override double ObjectDifficultyOf(DifficultyHitObject current)
        {
            const double skill_multiplier = 1.16;

            if (hasRelax)
                return 0;

            double decay = strainDecay(((OsuDifficultyHitObject)current).AdjustedDeltaTime);

            currentStrain *= decay;
            currentStrain += calculateAdjustedDifficulty(current) * (1 - decay) * skill_multiplier;

            double currentRhythm = RhythmEvaluator.EvaluateDifficultyOf(current);

            double totalStrain = currentStrain * currentRhythm;

            if (current.BaseObject is Slider)
                sliderStrains.Add(totalStrain);

            return totalStrain;
        }

        private double calculateAdjustedDifficulty(DifficultyHitObject current)
        {
            double difficulty = SpeedEvaluator.EvaluateDifficultyOf(current);

            if (hasAutopilot)
                difficulty *= 0.5;

            return difficulty;
        }

        public double RelevantObjectCount()
        {
            if (ObjectDifficulties.Count == 0)
                return 0;

            double maxStrain = ObjectDifficulties[0];
            for (int i = 1; i < ObjectDifficulties.Count; i++)
            {
                if (ObjectDifficulties[i] > maxStrain)
                    maxStrain = ObjectDifficulties[i];
            }

            if (maxStrain == 0)
                return 0;

            double sum = 0;
            for (int i = 0; i < ObjectDifficulties.Count; i++)
                sum += DiffUtils.Logistic(ObjectDifficulties[i] / maxStrain, 0.5, 12.0);
            return sum;
        }

        public double CountTopWeightedSliders(double difficultyValue)
        {
            if (sliderStrains.Count == 0)
                return 0;

            if (ObjectWeightSum == 0)
                return 0.0;

            double consistentTopObject = difficultyValue / ObjectWeightSum; // What would the top note be if all note values were identical

            if (consistentTopObject == 0)
                return 0;

            // Use a weighted sum of all notes. Constants are arbitrary and give nice values
            double sum = 0;
            for (int i = 0; i < sliderStrains.Count; i++)
                sum += DiffUtils.Logistic(sliderStrains[i] / consistentTopObject, 0.88, 10, 1.1);
            return sum;
        }
    }
}
