// Copyright (c) ppy Pty Ltd <contact@ppy.sh>. Licensed under the MIT Licence.
// See the LICENCE file in the repository root for full licence text.
// xc-osu!: concrete non-generic GlobalUniformData UBO so Mono LLVM-AOT compiles g_GlobalUniforms updates natively.

using System;
using System.Diagnostics;
using System.Runtime.CompilerServices;
using osu.Framework.Development;
using osu.Framework.Graphics.Rendering;
using osu.Framework.Statistics;
using osuTK.Graphics.ES30;
using GL = osu.Framework.Platform.Web.WebGL;

namespace osu.Framework.Graphics.OpenGL.Buffers
{
    internal sealed unsafe class GLGlobalUniformBuffer : IUniformBuffer<GlobalUniformData>, IGLUniformBuffer
    {
        private static readonly int size = sizeof(GlobalUniformData);

        private readonly GLRenderer renderer;
        private readonly bool useRing;

        private GlobalUniformData data;
        private int uboId;
        private int ringOffset;
        private ulong ringFrameIndex;
        private bool allocated;

        public GLGlobalUniformBuffer(GLRenderer renderer)
        {
            Trace.Assert(ThreadSafety.IsDrawThread);

            this.renderer = renderer;
            useRing = renderer.UseUniformRing;

            if (!useRing)
            {
                GL.GenBuffers(1, out uboId);
                setData(in data);
            }
        }

        public GlobalUniformData Data
        {
            [MethodImpl(MethodImplOptions.AggressiveInlining)]
            get => data;
            [MethodImpl(MethodImplOptions.AggressiveInlining)]
            set
            {
                if (value.Equals(data))
                    return;

                if (useRing)
                {
                    data = value;
                    ringFrameIndex = 0;
                    FrameStatistics.Increment(StatisticsCounterType.UniformUpl);
                }
                else
                    setData(in value);
            }
        }

        private void setData(in GlobalUniformData value)
        {
            data = value;

            renderer.BindUniformBufferTarget(uboId);

            if (!allocated)
            {
                if (RuntimeInfo.IsBrowser)
                {
                    GL.BufferData(BufferTarget.UniformBuffer, (IntPtr)size, IntPtr.Zero, BufferUsageHint.DynamicDraw);
                    fixed (GlobalUniformData* p = &data)
                        GL.BufferSubData(BufferTarget.UniformBuffer, IntPtr.Zero, (IntPtr)size, (IntPtr)p);
                }
                else
                {
                    GL.BufferData(BufferTarget.UniformBuffer, size, ref data, BufferUsageHint.DynamicDraw);
                }

                allocated = true;
            }
            else
            {
                fixed (GlobalUniformData* p = &data)
                    GL.BufferSubData(BufferTarget.UniformBuffer, IntPtr.Zero, (IntPtr)size, (IntPtr)p);
            }

            FrameStatistics.Increment(StatisticsCounterType.UniformUpl);
        }

        ~GLGlobalUniformBuffer()
        {
            if (!useRing)
                renderer.ScheduleDisposal(static b => b.Dispose(false), this);
        }

        public void Dispose()
        {
            if (!useRing)
                renderer.ScheduleDisposal(static v => v.Dispose(true), this);
            GC.SuppressFinalize(this);
        }

        private void Dispose(bool disposing)
        {
            if (useRing || uboId == -1)
                return;

            GL.DeleteBuffer(uboId);
            renderer.NotifyBufferDeleted(uboId);
            uboId = -1;
        }

        public int Id => useRing ? renderer.UniformRingBufferId : uboId;
        public int Offset => useRing ? ringOffset : 0;
        public int ByteSize => useRing ? size : 0;

        public void Flush()
        {
            if (!useRing)
                return;

            ulong frame = renderer.FrameIndex;
            if (ringFrameIndex == frame)
                return;

            ringOffset = renderer.AllocateUniformSlice(ref data, size);
            ringFrameIndex = frame;
        }
    }
}
