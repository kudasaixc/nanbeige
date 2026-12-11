// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System;
using System.Collections.Generic;
using System.Linq;
using osu.Game.Beatmaps;
using osu.Game.Rulesets.Difficulty;
using osu.Game.Rulesets.Difficulty.Preprocessing;
using osu.Game.Rulesets.Difficulty.Skills;
using osu.Game.Rulesets.Difficulty.Utils;
using osu.Game.Rulesets.Mods;
using osu.Game.Rulesets.Objects;
using osu.Game.Rulesets.Osu.Difficulty.Preprocessing;
using osu.Game.Rulesets.Osu.Difficulty.Skills;
using osu.Game.Rulesets.Osu.Difficulty.Utils;
using osu.Game.Rulesets.Osu.Mods;
using osu.Game.Rulesets.Osu.Objects;
using osu.Game.Rulesets.Scoring;
using osu.Game.Rulesets.Scoring.Legacy;
using osu.Game.Utils;

namespace osu.Game.Rulesets.Osu.Difficulty
{
    public class OsuDifficultyCalculator : DifficultyCalculator
    {
        public override int Version => 20260706;

        // Incremental prefix state for CalculateTimed() so O(N) beatmap metadata & legacy score simulation
        // don't turn into O(N^2) work + thousands of OsuScoreProcessor allocations during gameplay.
        private IBeatmap? progressiveBeatmap;
        private IBeatmap? cachedBaseBeatmap;
        private int cachedLegacyScoreBaseMultiplier;
        private int progressiveCount;
        private int progressiveHitCircleCount;
        private int progressiveSliderCount;
        private int progressiveSpinnerCount;
        private int progressiveMaxCombo;
        private double progressiveNestedScoreSum;
        private readonly OsuLegacyScoreSimulator progressiveSimulator = new OsuLegacyScoreSimulator();
        private LegacyScoreAttributes progressiveScoreAttributes;

        public OsuDifficultyCalculator(IRulesetInfo ruleset, IWorkingBeatmap beatmap)
            : base(ruleset, beatmap)
        {
        }

        private static void addCombo(HitObject hitObject, ref int combo)
        {
            if (hitObject.Judgement.MaxResult.AffectsCombo())
                combo++;

            var nested = hitObject.NestedHitObjects;
            for (int i = 0; i < nested.Count; i++)
                addCombo(nested[i], ref combo);
        }

        private void accumulateObject(HitObject obj)
        {
            switch (obj)
            {
                case HitCircle:
                    progressiveHitCircleCount++;
                    break;

                case Slider:
                    progressiveSliderCount++;
                    break;

                case Spinner:
                    progressiveSpinnerCount++;
                    break;
            }

            addCombo(obj, ref progressiveMaxCombo);
            progressiveNestedScoreSum += LegacyScoreUtils.CalculateObjectNestedScore(obj);
            progressiveSimulator.SimulateObject(obj, ref progressiveScoreAttributes);
        }

        protected override DifficultyAttributes CreateDifficultyAttributes(IBeatmap beatmap, Mod[] mods, Skill[] skills)
        {
            var hitObjects = beatmap.HitObjects;
            int totalHits = hitObjects.Count;
            if (totalHits == 0)
                return new OsuDifficultyAttributes { Mods = mods };

            Aim? aim = null;
            Aim? aimWithoutSliders = null;
            Speed? speed = null;
            Flashlight? flashlight = null;
            Reading? reading = null;

            for (int i = 0; i < skills.Length; i++)
            {
                switch (skills[i])
                {
                    case Aim a:
                        if (a.IncludeSliders) aim = a;
                        else aimWithoutSliders = a;
                        break;

                    case Speed s:
                        speed = s;
                        break;

                    case Flashlight f:
                        flashlight = f;
                        break;

                    case Reading r:
                        reading = r;
                        break;
                }
            }

            double aimDifficultyValue = aim!.DifficultyValue();
            double aimNoSlidersDifficultyValue = aimWithoutSliders!.DifficultyValue();
            double speedDifficultyValue = speed!.DifficultyValue();
            double readingDifficultyValue = reading!.DifficultyValue();

            double aimDifficultStrainCount = aim.CountTopWeightedStrains(aimDifficultyValue);
            double speedDifficultStrainCount = speed.CountTopWeightedObjectDifficulties(speedDifficultyValue);
            double readingDifficultNoteCount = reading.CountTopWeightedObjectDifficulties(readingDifficultyValue);

            double speedNotes = speed.RelevantObjectCount();

            double aimNoSlidersTopWeightedSliderCount = aimWithoutSliders.CountTopWeightedSliders(aimNoSlidersDifficultyValue);
            double aimNoSlidersDifficultStrainCount = aimWithoutSliders.CountTopWeightedStrains(aimNoSlidersDifficultyValue);

            double aimTopWeightedSliderFactor = aimNoSlidersTopWeightedSliderCount / Math.Max(1, aimNoSlidersDifficultStrainCount - aimNoSlidersTopWeightedSliderCount);

            double speedTopWeightedSliderCount = speed.CountTopWeightedSliders(speedDifficultyValue);
            double speedTopWeightedSliderFactor = speedTopWeightedSliderCount / Math.Max(1, speedDifficultStrainCount - speedTopWeightedSliderCount);

            double difficultSliders = aim.GetDifficultSliders();

            IBeatmap baseBeatmap = WorkingBeatmap.Beatmap;
            if (!ReferenceEquals(cachedBaseBeatmap, baseBeatmap))
            {
                cachedBaseBeatmap = baseBeatmap;
                cachedLegacyScoreBaseMultiplier = LegacyScoreUtils.CalculateDifficultyPeppyStars(baseBeatmap);
            }

            if (ReferenceEquals(beatmap, progressiveBeatmap) && totalHits == progressiveCount + 1)
            {
                accumulateObject(hitObjects[progressiveCount]);
                progressiveCount = totalHits;
            }
            else
            {
                progressiveBeatmap = beatmap;
                progressiveCount = totalHits;
                progressiveHitCircleCount = 0;
                progressiveSliderCount = 0;
                progressiveSpinnerCount = 0;
                progressiveMaxCombo = 0;
                progressiveNestedScoreSum = 0;
                progressiveScoreAttributes = default;
                progressiveSimulator.Begin(WorkingBeatmap);

                for (int i = 0; i < totalHits; i++)
                    accumulateObject(hitObjects[i]);
            }

            int hitCircleCount = progressiveHitCircleCount;
            int sliderCount = progressiveSliderCount;
            int spinnerCount = progressiveSpinnerCount;

            double aimRating = calculateAimDifficultyRating(aimDifficultyValue);
            double aimNoSlidersRating = calculateAimDifficultyRating(aimNoSlidersDifficultyValue);

            double sliderFactor = aimDifficultyValue > 0
                ? aimNoSlidersRating / aimRating
                : 1;

            double speedRating = calculateDifficultyRating(speedDifficultyValue);
            double readingRating = calculateDifficultyRating(readingDifficultyValue);

            double? flashlightRating = null;

            if (flashlight is not null)
                flashlightRating = calculateDifficultyRating(flashlight.DifficultyValue());

            double sliderNestedScorePerObject = progressiveNestedScoreSum / totalHits;
            double legacyScoreBaseMultiplier = cachedLegacyScoreBaseMultiplier;
            var scoreAttributes = progressiveSimulator.BuildAttributes(progressiveScoreAttributes);

            double baseAimPerformance = OsuPerformanceCalculator.DifficultyToPerformance(aimRating);
            double baseSpeedPerformance = HarmonicSkill.DifficultyToPerformance(speedRating);
            double baseReadingPerformance = HarmonicSkill.DifficultyToPerformance(readingRating);

            double baseFlashlightPerformance = flashlightRating != null
                ? Flashlight.DifficultyToPerformance(flashlightRating.Value)
                : 0.0;

            double baseCognitionPerformance = SumCognitionDifficulty(baseReadingPerformance, baseFlashlightPerformance);

            double basePerformance = DiffUtils.Norm(OsuPerformanceCalculator.PERFORMANCE_NORM_EXPONENT, baseAimPerformance, baseSpeedPerformance, baseCognitionPerformance);

            double starRating = calculateStarRating(basePerformance);

            OsuDifficultyAttributes attributes = new OsuDifficultyAttributes
            {
                StarRating = starRating,
                Mods = mods,
                AimDifficulty = aimRating,
                AimDifficultSliderCount = difficultSliders,
                SpeedDifficulty = speedRating,
                SpeedNoteCount = speedNotes,
                FlashlightDifficulty = flashlightRating,
                ReadingDifficulty = readingRating,
                SliderFactor = sliderFactor,
                AimDifficultStrainCount = aimDifficultStrainCount,
                SpeedDifficultStrainCount = speedDifficultStrainCount,
                ReadingDifficultNoteCount = readingDifficultNoteCount,
                AimTopWeightedSliderFactor = aimTopWeightedSliderFactor,
                SpeedTopWeightedSliderFactor = speedTopWeightedSliderFactor,
                MaxCombo = progressiveMaxCombo,
                HitCircleCount = hitCircleCount,
                SliderCount = sliderCount,
                SpinnerCount = spinnerCount,
                NestedScorePerObject = sliderNestedScorePerObject,
                LegacyScoreBaseMultiplier = legacyScoreBaseMultiplier,
                MaximumLegacyComboScore = scoreAttributes.ComboScore
            };

            return attributes;
        }

        public static double SumCognitionDifficulty(double reading, double flashlight)
        {
            if (reading <= 0)
                return flashlight;

            if (flashlight <= 0)
                return reading;

            // Nerf flashlight value in cognition sum when reading is greater than flashlight
            return DiffUtils.Norm(OsuPerformanceCalculator.PERFORMANCE_NORM_EXPONENT, reading, flashlight * Math.Clamp(flashlight / reading, 0.25, 1.0));
        }

        private double calculateAimDifficultyRating(double difficultyValue) => DiffUtils.Pow(difficultyValue, 0.63) * 0.02275;

        private double calculateDifficultyRating(double difficultyValue) => Math.Sqrt(difficultyValue) * 0.0675;

        private double calculateStarRating(double basePerformance)
        {
            return Math.Cbrt(basePerformance * OsuPerformanceCalculator.PERFORMANCE_BASE_MULTIPLIER);
        }

        protected override IEnumerable<DifficultyHitObject> CreateDifficultyHitObjects(IBeatmap beatmap, Mod[] mods)
        {
            List<DifficultyHitObject> objects = new List<DifficultyHitObject>(beatmap.HitObjects.Count);

            double clockRate = ModUtils.CalculateRateWithMods(mods);

            // The first jump is formed by the first two hitobjects of the map.
            // If the map has less than two OsuHitObjects, the enumerator will not return anything.
            for (int i = 1; i < beatmap.HitObjects.Count; i++)
            {
                objects.Add(new OsuDifficultyHitObject(beatmap.HitObjects[i], beatmap.HitObjects[i - 1], clockRate, objects, objects.Count));
            }

            return objects;
        }

        protected override Skill[] CreateSkills(IBeatmap beatmap, Mod[] mods)
        {
            var skills = new List<Skill>
            {
                new Aim(mods, true),
                new Aim(mods, false),
                new Speed(mods),
                new Reading(mods)
            };

            if (mods.Any(h => h is OsuModFlashlight))
                skills.Add(new Flashlight(mods, beatmap.HitObjects.Count));

            return skills.ToArray();
        }

        protected override Mod[] DifficultyAdjustmentMods => new Mod[]
        {
            new OsuModTouchDevice(),
            new OsuModDoubleTime(),
            new OsuModHalfTime(),
            new OsuModEasy(),
            new OsuModHardRock(),
            new OsuModFlashlight(),
            new OsuModHidden(),
        };
    }
}
