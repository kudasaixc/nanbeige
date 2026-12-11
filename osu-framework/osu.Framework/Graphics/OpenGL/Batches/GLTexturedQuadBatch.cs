// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.
// xc-osu!: concrete non-generic quad batch for TexturedVertex2D with direct AddQuad fast path.

using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using osu.Framework.Graphics.OpenGL.Buffers;
using osu.Framework.Graphics.Rendering;
using osu.Framework.Graphics.Rendering.Vertices;
using osu.Framework.Statistics;
using osuTK.Graphics.ES30;

namespace osu.Framework.Graphics.OpenGL.Batches
{
    internal interface ITexturedQuadBatch : IVertexBatch<TexturedVertex2D>
    {
        void AddQuad(in TexturedVertex2D v0, in TexturedVertex2D v1, in TexturedVertex2D v2, in TexturedVertex2D v3);
    }

    internal sealed class GLTexturedQuadBatch : ITexturedQuadBatch
    {
        private readonly List<GLTexturedQuadBuffer> vertexBuffers = new List<GLTexturedQuadBuffer>();
        private readonly GLRenderer renderer;
        private readonly int maxBuffers;

        private int changeBeginIndex = -1;
        private int changeEndIndex = -1;
        private int currentBufferIndex;
        private int currentVertexIndex;

        public int Size { get; }

        public Action<TexturedVertex2D> AddAction { get; }

        public GLTexturedQuadBatch(GLRenderer renderer, int size, int maxBuffers)
        {
            Size = size;
            this.renderer = renderer;
            this.maxBuffers = maxBuffers;
            AddAction = Add;
        }

        public void Dispose()
        {
            foreach (var vbo in vertexBuffers)
                vbo.Dispose();
            GC.SuppressFinalize(this);
        }

        void IVertexBatch.ResetCounters()
        {
            changeBeginIndex = -1;
            currentBufferIndex = 0;
            currentVertexIndex = 0;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public void Add(TexturedVertex2D v)
        {
            renderer.SetActiveBatch(this);

            if (currentBufferIndex < vertexBuffers.Count && currentVertexIndex >= vertexBuffers[currentBufferIndex].Size)
            {
                Draw();
                FrameStatistics.Increment(StatisticsCounterType.VBufOverflow);
            }

            while (currentBufferIndex >= vertexBuffers.Count)
                vertexBuffers.Add(new GLTexturedQuadBuffer(renderer, Size, BufferUsageHint.DynamicDraw));

            if (vertexBuffers[currentBufferIndex].SetVertex(currentVertexIndex, in v))
            {
                if (changeBeginIndex == -1)
                    changeBeginIndex = currentVertexIndex;

                changeEndIndex = currentVertexIndex + 1;
            }

            ++currentVertexIndex;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public void AddQuad(in TexturedVertex2D v0, in TexturedVertex2D v1, in TexturedVertex2D v2, in TexturedVertex2D v3)
        {
            renderer.SetActiveBatch(this);

            if (currentBufferIndex < vertexBuffers.Count && currentVertexIndex + 4 > vertexBuffers[currentBufferIndex].Size)
            {
                Draw();
                FrameStatistics.Increment(StatisticsCounterType.VBufOverflow);
            }

            while (currentBufferIndex >= vertexBuffers.Count)
                vertexBuffers.Add(new GLTexturedQuadBuffer(renderer, Size, BufferUsageHint.DynamicDraw));

            vertexBuffers[currentBufferIndex].SetQuad(currentVertexIndex, in v0, in v1, in v2, in v3, ref changeBeginIndex, ref changeEndIndex);
            currentVertexIndex += 4;
        }

        public int Draw()
        {
            int countToDraw = currentVertexIndex;
            currentVertexIndex = 0;

            if (countToDraw == 0)
                return 0;

            GLTexturedQuadBuffer vertexBuffer = vertexBuffers[currentBufferIndex];
            if (changeBeginIndex >= 0)
                vertexBuffer.UpdateRange(changeBeginIndex, changeEndIndex, countToDraw);

            vertexBuffer.DrawRange(0, countToDraw);

            currentBufferIndex = (currentBufferIndex + 1) % maxBuffers;
            changeBeginIndex = -1;

            return countToDraw;
        }
    }
}
