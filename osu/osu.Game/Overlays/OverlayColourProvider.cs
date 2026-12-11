// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.

using osu.Framework.Extensions.Color4Extensions;
using osuTK.Graphics;

namespace osu.Game.Overlays
{
    public class OverlayColourProvider
    {
        /// <summary>
        /// The hue degree associated with the colour shades provided by this <see cref="OverlayColourProvider"/>.
        /// </summary>
        public int Hue { get; private set; }

        public OverlayColourProvider(OverlayColourScheme colourScheme)
            : this(colourScheme.GetHue())
        {
        }

        public OverlayColourProvider(int hue)
        {
            Hue = hue;
        }

        // Note that the following five colours are also defined in `OsuColour` as `{colourScheme}{0,1,2,3,4}`.
        // The difference as to which should be used where comes down to context.
        // If the colour in question is supposed to always match the view in which it is displayed theme-wise, use `OverlayColourProvider`.
        // If the colour usage is special and in general differs from the surrounding view in choice of hue, use the `OsuColour` constants.
        public Color4 Colour0 => isNanbeige ? Color4Extensions.FromHex(@"F5EBDD") : getColour(1, 0.8f);
        public Color4 Colour1 => isNanbeige ? Color4Extensions.FromHex(@"E3C9A0") : getColour(1, 0.7f);
        public Color4 Colour2 => isNanbeige ? Color4Extensions.FromHex(@"C9A978") : getColour(0.8f, 0.6f);
        public Color4 Colour3 => isNanbeige ? Color4Extensions.FromHex(@"9E7E50") : getColour(0.6f, 0.5f);
        public Color4 Colour4 => isNanbeige ? Color4Extensions.FromHex(@"4A3D2D") : getColour(0.4f, 0.3f);

        public Color4 Highlight1 => isNanbeige ? Color4Extensions.FromHex(@"E3C9A0") : getColour(1, 0.7f);
        public Color4 Content1 => isNanbeige ? Color4Extensions.FromHex(@"F5EBDD") : getColour(0.4f, 1);
        public Color4 Content2 => isNanbeige ? Color4Extensions.FromHex(@"E5D8C7") : getColour(0.4f, 0.9f);
        public Color4 Light1 => isNanbeige ? Color4Extensions.FromHex(@"E3D4BF") : getColour(0.4f, 0.8f);
        public Color4 Light2 => isNanbeige ? Color4Extensions.FromHex(@"D4C3AC") : getColour(0.4f, 0.75f);
        public Color4 Light3 => isNanbeige ? Color4Extensions.FromHex(@"C2B097") : getColour(0.4f, 0.7f);
        public Color4 Light4 => isNanbeige ? Color4Extensions.FromHex(@"8C7D6A") : getColour(0.4f, 0.5f);
        public Color4 Dark1 => isNanbeige ? Color4Extensions.FromHex(@"4D4337") : getColour(0.2f, 0.35f);
        public Color4 Dark2 => isNanbeige ? Color4Extensions.FromHex(@"3F372D") : getColour(0.2f, 0.3f);
        public Color4 Dark3 => isNanbeige ? Color4Extensions.FromHex(@"332D25") : getColour(0.2f, 0.25f);
        public Color4 Dark4 => isNanbeige ? Color4Extensions.FromHex(@"29241E") : getColour(0.2f, 0.2f);
        public Color4 Dark5 => isNanbeige ? Color4Extensions.FromHex(@"211D18") : getColour(0.2f, 0.15f);
        public Color4 Dark6 => isNanbeige ? Color4Extensions.FromHex(@"191714") : getColour(0.2f, 0.1f);
        public Color4 Foreground1 => isNanbeige ? Color4Extensions.FromHex(@"A69885") : getColour(0.1f, 0.6f);
        public Color4 Background1 => isNanbeige ? Color4Extensions.FromHex(@"52493D") : getColour(0.1f, 0.4f);
        public Color4 Background2 => isNanbeige ? Color4Extensions.FromHex(@"3F372E") : getColour(0.1f, 0.3f);
        public Color4 Background3 => isNanbeige ? Color4Extensions.FromHex(@"332D25") : getColour(0.1f, 0.25f);
        public Color4 Background4 => isNanbeige ? Color4Extensions.FromHex(@"29241E") : getColour(0.1f, 0.2f);
        public Color4 Background5 => isNanbeige ? Color4Extensions.FromHex(@"211D18") : getColour(0.1f, 0.15f);
        public Color4 Background6 => isNanbeige ? Color4Extensions.FromHex(@"191714") : getColour(0.1f, 0.1f);

        private bool isNanbeige => Hue is >= 28 and <= 44;

        /// <summary>
        /// Changes the <see cref="Hue"/> to a different degree.
        /// Note that this does not trigger any kind of signal to any drawable that received colours from here, all drawables need to be updated manually.
        /// </summary>
        /// <param name="colourScheme">The proposed colour scheme.</param>
        public void ChangeColourScheme(OverlayColourScheme colourScheme) => ChangeColourScheme(colourScheme.GetHue());

        /// <summary>
        /// Changes the <see cref="Hue"/> to a different degree.
        /// Note that this does not trigger any kind of signal to any drawable that received colours from here, all drawables need to be updated manually.
        /// </summary>
        /// <param name="hue">The proposed hue degree.</param>
        public void ChangeColourScheme(int hue) => Hue = hue;

        private Color4 getColour(float saturation, float lightness) => Framework.Graphics.Colour4.FromHSL(Hue / 360f, saturation, lightness);
    }
}
