// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Resources;
using System.Threading;
using System.Threading.Tasks;
using osu.Framework.Localisation;

namespace osu.Game.Localisation
{
    public class ResourceManagerLocalisationStore : ILocalisationStore
    {
        private readonly Dictionary<string, string?> lookupCache = new Dictionary<string, string?>();
        private readonly Dictionary<string, ResourceManager> resourceManagers = new Dictionary<string, ResourceManager>();

        public ResourceManagerLocalisationStore(string cultureCode)
        {
            EffectiveCulture = new CultureInfo(cultureCode);
        }

        public void Dispose()
        {
        }

        private static readonly System.Text.RegularExpressions.Regex mode_standard_regex =
            new System.Text.RegularExpressions.Regex(@"(?<![\w-])osu!(?:standard|std)\b", System.Text.RegularExpressions.RegexOptions.Compiled | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        private static readonly System.Text.RegularExpressions.Regex mode_taiko_regex =
            new System.Text.RegularExpressions.Regex(@"(?<![\w-])osu!taiko\b", System.Text.RegularExpressions.RegexOptions.Compiled | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        private static readonly System.Text.RegularExpressions.Regex mode_catch_regex =
            new System.Text.RegularExpressions.Regex(@"(?<![\w-])osu!catch\b", System.Text.RegularExpressions.RegexOptions.Compiled | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        private static readonly System.Text.RegularExpressions.Regex mode_mania_regex =
            new System.Text.RegularExpressions.Regex(@"(?<![\w-])osu!mania\b", System.Text.RegularExpressions.RegexOptions.Compiled | System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        private static readonly System.Text.RegularExpressions.Regex branding_regex =
            new System.Text.RegularExpressions.Regex(@"(?<![\w-])osu!(?:lazer)?(?!stable|web)", System.Text.RegularExpressions.RegexOptions.Compiled);

        /// <summary>
        /// Nanbeige!: every translated string names the game "Nanbeige!" and modes Standard / Taiko / Catch / Mania.
        /// </summary>
        public static string? Branding(string? text)
        {
            if (text == null) return null;
            text = mode_standard_regex.Replace(text, "Standard");
            text = mode_taiko_regex.Replace(text, "Taiko");
            text = mode_catch_regex.Replace(text, "Catch");
            text = mode_mania_regex.Replace(text, "Mania");
            return branding_regex.Replace(text, "Nanbeige!");
        }

        public string? Get(string lookup)
        {
            lock (lookupCache)
            {
                if (lookupCache.TryGetValue(lookup, out string? cached))
                    return cached;
            }

            string? result = Branding(getInternal(lookup));

            lock (lookupCache)
            {
                // It's important to cache both lookup successes and failures here.
                // The strings cannot really change under the game, so there's no risk of having a lookup fail now but succeed at some point later,
                // and lookup failures are *more* costly than successes as they incur a scan of *all* strings in resources.
                lookupCache[lookup] = result;
            }

            return result;
        }

        private string? getInternal(string lookup)
        {
            string[] split = lookup.Split(':');

            if (split.Length < 2)
                return null;

            string ns = split[0];
            string key = split[1];

            lock (resourceManagers)
            {
                if (!resourceManagers.TryGetValue(ns, out var manager))
                {
                    var loadedAssemblies = AppDomain.CurrentDomain.GetAssemblies();

                    // Traverse backwards through periods in the namespace to find a matching assembly.
                    string assemblyName = ns;

                    while (!string.IsNullOrEmpty(assemblyName))
                    {
                        var matchingAssembly = loadedAssemblies.FirstOrDefault(asm => asm.GetName().Name == assemblyName);

                        if (matchingAssembly != null)
                        {
                            resourceManagers[ns] = manager = new ResourceManager(ns, matchingAssembly);
                            break;
                        }

                        int lastIndex = Math.Max(0, assemblyName.LastIndexOf('.'));
                        assemblyName = assemblyName.Substring(0, lastIndex);
                    }
                }

                if (manager == null)
                    return null;

                // When using the English culture, prefer the fallbacks rather than osu-resources baked strings.
                // They are guaranteed to be up-to-date, and is also what a developer expects to see when making changes to `xxxStrings.cs` files.
                if (EffectiveCulture.Name == @"en")
                    return null;

                try
                {
                    return manager.GetString(key, EffectiveCulture);
                }
                catch (MissingManifestResourceException)
                {
                    // in the case the manifest is missing, it is likely that the user is adding code-first implementations of new localisation namespaces.
                    // it's fine to ignore this as localisation will fallback to default values.
                    return null;
                }
            }
        }

        public Task<string?> GetAsync(string lookup, CancellationToken cancellationToken = default)
        {
            return Task.FromResult(Get(lookup));
        }

        public Stream GetStream(string name)
        {
            throw new NotImplementedException();
        }

        public IEnumerable<string> GetAvailableResources()
        {
            throw new NotImplementedException();
        }

        public CultureInfo EffectiveCulture { get; }
    }
}
