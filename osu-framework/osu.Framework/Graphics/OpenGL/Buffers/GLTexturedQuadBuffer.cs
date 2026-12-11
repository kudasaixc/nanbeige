// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.
// xc-osu!: concrete non-generic TexturedVertex2D quad buffer so Mono LLVM-AOT compiles the entire hot vertex path
// natively (avoiding gsharedvt -> mono_interp_exec_method fallback on generic GLVertexBuffer<T> with T*/Span<T>).

using System;
using System.Buffers;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using System.Runtime.InteropServices;
using System.Threading;
using osu.Framework.Development;
using osu.Framework.Graphics.Rendering;
using osu.Framework.Graphics.Rendering.Vertices;
using osu.Framework.Statistics;
using osuTK.Graphics.ES30;
using SixLabors.ImageSharp.Memory;
using GL = osu.Framework.Platform.Web.WebGL;

namespace osu.Framework.Graphics.OpenGL.Buffers
{
    internal sealed unsafe class GLTexturedQuadBuffer : IVertexBuffer, IDisposable
    {
        private static readonly int stride = sizeof(TexturedVertex2D);

        private readonly GLRenderer renderer;
        private readonly BufferUsageHint usage;
        private readonly int amountIndices;

        private Memory<TexturedVertex2D> vertexMemory;
        private IMemoryOwner<TexturedVertex2D>? memoryOwner;
        private IntPtr nativeMemoryPtr;

        private bool isInitialised;
        private bool pooledDirty;
        private int vaoId;
        private int vboId;

        public int Size { get; }

        public ulong LastUseFrameIndex { get; private set; }

        public bool InUse => LastUseFrameIndex > 0;

        public GLTexturedQuadBuffer(GLRenderer renderer, int amountQuads, BufferUsageHint usage)
        {
            this.renderer = renderer;
            this.usage = usage;
            Size = amountQuads * IRenderer.VERTICES_PER_QUAD;
            amountIndices = amountQuads * IRenderer.INDICES_PER_QUAD;
            Debug.Assert(amountIndices <= IRenderer.MAX_VERTICES);
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private TexturedVertex2D* ensureBrowserPtr()
        {
            ThreadSafety.EnsureDrawThread();

            if (LastUseFrameIndex == 0)
            {
                nativeMemoryPtr = (IntPtr)NativeMemory.AllocZeroed((nuint)Math.Max(1, Size), (nuint)stride);
                renderer.RegisterVertexBufferUse(this);
            }

            LastUseFrameIndex = renderer.FrameIndex;
            return (TexturedVertex2D*)nativeMemoryPtr;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        private Span<TexturedVertex2D> ensureDesktopSpan()
        {
            ThreadSafety.EnsureDrawThread();

            if (LastUseFrameIndex == 0)
            {
                memoryOwner = SixLabors.ImageSharp.Configuration.Default.MemoryAllocator.Allocate<TexturedVertex2D>(Size, AllocationOptions.Clean);
                vertexMemory = memoryOwner.Memory;
                renderer.RegisterVertexBufferUse(this);
            }

            LastUseFrameIndex = renderer.FrameIndex;
            return vertexMemory.Span;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public bool SetVertex(int vertexIndex, in TexturedVertex2D vertex)
        {
            if (RuntimeInfo.IsBrowser)
            {
                TexturedVertex2D* dst = ensureBrowserPtr() + vertexIndex;
                bool isNew = !dst->Equals(vertex);
                *dst = vertex;
                return isNew;
            }

            ref TexturedVertex2D cur = ref ensureDesktopSpan()[vertexIndex];
            bool changed = !cur.Equals(vertex);
            cur = vertex;
            return changed;
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public void SetQuad(int startVertex, in TexturedVertex2D v0, in TexturedVertex2D v1, in TexturedVertex2D v2, in TexturedVertex2D v3,
                            ref int changeBegin, ref int changeEnd)
        {
            if (RuntimeInfo.IsBrowser)
            {
                TexturedVertex2D* dst = ensureBrowserPtr() + startVertex;

                if (!dst[0].Equals(v0)) { dst[0] = v0; if (changeBegin < 0) changeBegin = startVertex; changeEnd = startVertex + 1; }
                if (!dst[1].Equals(v1)) { dst[1] = v1; if (changeBegin < 0) changeBegin = startVertex + 1; changeEnd = startVertex + 2; }
                if (!dst[2].Equals(v2)) { dst[2] = v2; if (changeBegin < 0) changeBegin = startVertex + 2; changeEnd = startVertex + 3; }
                if (!dst[3].Equals(v3)) { dst[3] = v3; if (changeBegin < 0) changeBegin = startVertex + 3; changeEnd = startVertex + 4; }
                return;
            }

            Span<TexturedVertex2D> span = ensureDesktopSpan();
            if (!span[startVertex].Equals(v0)) { span[startVertex] = v0; if (changeBegin < 0) changeBegin = startVertex; changeEnd = startVertex + 1; }
            if (!span[startVertex + 1].Equals(v1)) { span[startVertex + 1] = v1; if (changeBegin < 0) changeBegin = startVertex + 1; changeEnd = startVertex + 2; }
            if (!span[startVertex + 2].Equals(v2)) { span[startVertex + 2] = v2; if (changeBegin < 0) changeBegin = startVertex + 2; changeEnd = startVertex + 3; }
            if (!span[startVertex + 3].Equals(v3)) { span[startVertex + 3] = v3; if (changeBegin < 0) changeBegin = startVertex + 3; changeEnd = startVertex + 4; }
        }

        private void initialise()
        {
            ThreadSafety.EnsureDrawThread();

            int byteSize = Size * stride;

            vboId = GL.GenBuffer();
            renderer.BindArrayBuffer(vboId);

            if (RuntimeInfo.IsBrowser)
            {
                // WebGL2 guarantees zero-initialised buffer storage when passing IntPtr.Zero, avoiding a synchronous
                // wasm->JS upload of the full buffer right before UpdateRange uploads the active slice.
                GL.BufferData(BufferTarget.ArrayBuffer, (IntPtr)byteSize, IntPtr.Zero, usage);
            }
            else
            {
                GL.BufferData(BufferTarget.ArrayBuffer, (IntPtr)byteSize, ref ensureDesktopSpan()[0], usage);
            }

            // Hardcoded TexturedVertex2D attribute layout (matches TexturedVertex2D.cs, avoids reflection/gsharedvt):
            // 0: Position (vec2, 0), 1: Colour (vec4, 8), 2: TexturePosition (vec2, 24),
            // 3: TextureRect (vec4, 32), 4: BlendRange (vec2, 48), 5: backbufferDrawDepth (float, 56).
            Debug.Assert(stride == 60);
            GL.EnableVertexAttribArray(0);
            GL.VertexAttribPointer(0, 2, VertexAttribPointerType.Float, false, stride, (IntPtr)0);
            GL.EnableVertexAttribArray(1);
            GL.VertexAttribPointer(1, 4, VertexAttribPointerType.Float, false, stride, (IntPtr)8);
            GL.EnableVertexAttribArray(2);
            GL.VertexAttribPointer(2, 2, VertexAttribPointerType.Float, false, stride, (IntPtr)24);
            GL.EnableVertexAttribArray(3);
            GL.VertexAttribPointer(3, 4, VertexAttribPointerType.Float, false, stride, (IntPtr)32);
            GL.EnableVertexAttribArray(4);
            GL.VertexAttribPointer(4, 2, VertexAttribPointerType.Float, false, stride, (IntPtr)48);
            GL.EnableVertexAttribArray(5);
            GL.VertexAttribPointer(5, 1, VertexAttribPointerType.Float, false, stride, (IntPtr)56);

            GL.BindBuffer(BufferTarget.ElementArrayBuffer, GLQuadIndexData.EBO_ID);

            if (amountIndices > GLQuadIndexData.MaxAmountIndices)
            {
                ushort[] indices = new ushort[amountIndices];

                for (int i = 0, j = 0; j < amountIndices; i += IRenderer.VERTICES_PER_QUAD, j += IRenderer.INDICES_PER_QUAD)
                {
                    indices[j] = (ushort)i;
                    indices[j + 1] = (ushort)(i + 1);
                    indices[j + 2] = (ushort)(i + 3);
                    indices[j + 3] = (ushort)(i + 2);
                    indices[j + 4] = (ushort)(i + 3);
                    indices[j + 5] = (ushort)(i + 1);
                }

                GL.BufferData(BufferTarget.ElementArrayBuffer, (IntPtr)(amountIndices * sizeof(ushort)), indices, BufferUsageHint.StaticDraw);

                GLQuadIndexData.MaxAmountIndices = amountIndices;
            }
        }

        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public void Bind()
        {
            ObjectDisposedException.ThrowIf(isDisposed, this);

            if (!isInitialised)
            {
                if (renderer.TryTakePooledVertexArray(typeof(GLTexturedQuadBuffer), Size * stride, out vaoId, out vboId))
                {
                    renderer.BindVertexArray(vaoId);
                    pooledDirty = true;
                }
                else
                {
                    renderer.BindVertexArray(vaoId = GL.GenVertexArray());
                    initialise();
                }

                isInitialised = true;
            }
            else
                renderer.BindVertexArray(vaoId);
        }

        public void UpdateRange(int startIndex, int endIndex, int minEndIndex = 0)
        {
            Bind();

            if (pooledDirty)
            {
                startIndex = 0;
                if (minEndIndex > endIndex)
                    endIndex = minEndIndex;
                pooledDirty = false;
            }

            int countVertices = endIndex - startIndex;
            renderer.BindArrayBuffer(vboId);

            if (RuntimeInfo.IsBrowser)
            {
                TexturedVertex2D* ptr = ensureBrowserPtr();
                GL.BufferSubData(BufferTarget.ArrayBuffer, (IntPtr)(startIndex * stride), (IntPtr)(countVertices * stride), (IntPtr)(ptr + startIndex));
            }
            else
            {
                GL.BufferSubData(BufferTarget.ArrayBuffer, (IntPtr)(startIndex * stride), (IntPtr)(countVertices * stride), ref ensureDesktopSpan()[startIndex]);
            }

            FrameStatistics.Add(StatisticsCounterType.VerticesUpl, countVertices);
        }

        public void DrawRange(int startIndex, int endIndex)
        {
            Bind();
            if (pooledDirty)
                UpdateRange(0, endIndex);
            renderer.DrawVertices(PrimitiveTopology.Triangles, 3 * startIndex / 2, 3 * (endIndex - startIndex) / 2);
        }

        private bool isDisposed;

        ~GLTexturedQuadBuffer()
        {
            renderer.ScheduleDisposal(static v => v.Dispose(false), this);
        }

        public void Dispose()
        {
            Dispose(true);
            GC.SuppressFinalize(this);
        }

        private void Dispose(bool disposing)
        {
            if (isDisposed)
                return;

            ((IVertexBuffer)this).Free();
            isDisposed = true;
        }

        void IVertexBuffer.Free()
        {
            if (isInitialised && !renderer.TryPoolVertexArray(typeof(GLTexturedQuadBuffer), Size * stride, vaoId, vboId))
            {
                GL.DeleteBuffer(vboId);
                renderer.NotifyBufferDeleted(vboId);
                GL.DeleteVertexArray(vaoId);
                renderer.NotifyVertexArrayDeleted(vaoId);
            }

            IntPtr nativePtr = Interlocked.Exchange(ref nativeMemoryPtr, IntPtr.Zero);
            if (nativePtr != IntPtr.Zero)
                NativeMemory.Free((void*)nativePtr);

            memoryOwner?.Dispose();
            memoryOwner = null;
            vertexMemory = Memory<TexturedVertex2D>.Empty;

            LastUseFrameIndex = 0;
            isInitialised = false;
            pooledDirty = false;
        }
    }
}
