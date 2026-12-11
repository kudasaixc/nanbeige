# Nanbeige!
WebAssembly osu!lazer implementation

**osu!lazer's original C# code (osu!standard, menus, skins, replays, multiplayer) running natively in the browser on WebAssembly.**

Web port by **xc softworks** (kudasaixc) · https://nanbeige.xcsoftworks.com

> Nanbeige! is a fan-made, non-commercial web port. osu! and osu!lazer are by ppy Pty Ltd (MIT licence);
> this project is not affiliated with or endorsed by ppy. (oh no it isn't at all)

## What's in here

| Path | What |
|---|---|
| `osu/` | osu!lazer source (fork): browser guards, Nanbeige! branding, `osu.Web` host project |
| `osu-framework/` | osu-framework (fork): `Platform/Web` holds the WebGL2 renderer on an OffscreenCanvas worker, web window/input, WebHID + Pointer Events tablet handler (area, rotation, pressure), managed MD5, same-origin proxying |
| `native/xcbass` | BASS / BASS_FX / BASSmix API reimplemented in C → AudioWorklet |
| `native/realm-dotnet` | Realm .NET wrappers + realm-core, patched for wasm (`util/xcvfs.*`: coherent in-memory file images, mmap, flock) |
| `native/veldrid-spirv` | shaderc + SPIRV-Cross compiled to wasm for runtime shader translation |
| `native/realm-test` | fast realm-core sanity test under node |
| `tools/` | Browser build scripts, WebAssembly tooling and client tests |

## Building

Requirements: .NET SDK 10 with `wasm-tools` and `wasm-experimental` workloads, emscripten 3.1.56 (from the workload pack).

```sh
source native/emenv.sh
native/xcbass/build.sh          # audio
native/build-realm.sh           # realm (then: ninja realm-wrappers, emar -M < native/realm-merge.mri)
tools/devpub.sh                 # publishes the client to out/dev/wwwroot
tools/aotpub.sh                 # release build (mixed AOT) to out/aot/wwwroot; needs ~8 GB of free RAM, 15 GB+ to compile in parallel
```

The page must be served with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` (multithreaded wasm). Add `?log` to the URL for verbose logs in the devtools console.

## Licence

Nanbeige! is MIT-licensed. Everyone is welcome to use, modify and build upon its source code, including those who previously dismissed it as "AI slop". Innovation doesn't need anyone's approval.

Upstream components keep their own licences (`osu/LICENCE`, `osu-framework/LICENCE`, `native/realm-dotnet/LICENSE`, …).

The game resources pulled in through `ppy.osu.Game.Resources` ([osu-resources](https://github.com/ppy/osu-resources), © ppy Pty Ltd) are
under CC BY-NC 4.0, so any deployment must stay non-commercial. "osu!" and "ppy" are trademarks of ppy Pty Ltd and are not
covered by any of these licences.
