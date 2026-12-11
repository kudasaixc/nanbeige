#!/bin/bash
# xc-osu! lightweight iOS / low-RAM release publish (interpreted + trimmed + respack + 1 GB max heap + 1 MB stacks).
# Output: out/iostest/wwwroot (never touches out/aot or out/dev). xc softworks (kudasaixc)
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export DOTNET_ROOT=${DOTNET_ROOT:-$HOME/.dotnet} PATH=$HOME/.dotnet:$PATH DOTNET_NOLOGO=1 DOTNET_CLI_TELEMETRY_OPTOUT=1
cd "$ROOT/osu/osu.Web"
start=$(date +%s)
mkdir -p "$ROOT/out"
OUT=${XC_IOS_OUT:-$ROOT/out/iostest}
log="$OUT.log"

packdir="$ROOT/osu/osu.Web/obj/ios/respack"
mkdir -p "$packdir"
resver=$(grep -oP 'ppy.osu.Game.Resources" Version="\K[^"]+' "$ROOT/osu/osu.Game/osu.Game.csproj")
resdll="$HOME/.nuget/packages/ppy.osu.game.resources/$resver/lib/net8.0/osu.Game.Resources.dll"
[ -f "$ROOT/tools/respack/bin/out/respack.dll" ] || dotnet build "$ROOT/tools/respack" -c Release -o "$ROOT/tools/respack/bin/out" > /dev/null
dotnet "$ROOT/tools/respack/bin/out/respack.dll" "$resdll" "$packdir" "$packdir/substitutions.xml"

python3 "$ROOT/tools/portstats.py" "$ROOT/osu/osu.Web/wwwroot/launcher/build.json" || true

if ! dotnet publish -c Release -o "$OUT" -p:XcIos=true \
    -p:XcResPackSubstitutions="$packdir/substitutions.xml" \
    -p:CompressionEnabled=false -p:WasmEmitSymbolMap=true -p:UseSharedCompilation=false "$@" > "$log" 2>&1; then
  grep -E " error |error :|Build FAILED|failed" "$log" | head -40 || true
  echo "iospub FAILED in $(( $(date +%s) - start ))s: see $log" >&2
  exit 1
fi
grep -E " error |error :|Build succeeded|Time Elapsed" "$log" | sed 's/\[\/.*//' | sort -u | head -40 || true

cp "$ROOT"/osu/osu.Web/wwwroot/manifest.webmanifest "$ROOT"/osu/osu.Web/wwwroot/icon* "$OUT/wwwroot/" 2>/dev/null || true
packfile=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["file"])' "$packdir/osu.Game.Resources.xcpack.json")
rm -f "$OUT"/wwwroot/_framework/osu.Game.Resources.*.xcpack*
cp "$packdir/$packfile" "$OUT/wwwroot/_framework/"
{ echo "// xc-osu!: written by tools/iospub.sh (tools/respack) for this build"; echo "export default $(cat "$packdir/osu.Game.Resources.xcpack.json");"; } > "$OUT/wwwroot/js/xc-respack-manifest.js"
echo "iospub: resource pack $packfile"

python3 "$ROOT/tools/prune-framework.py" "$OUT/wwwroot" || true

# instrument dotnet.native.worker.*.mjs so worker crashes broadcast ex.stack before __emscripten_thread_crashed()
python3 - "$OUT/wwwroot/_framework" <<'PY'
import glob, pathlib, sys
needle = 'catch(ex){Module["__emscripten_thread_crashed"]?.();throw ex}'
repl = 'catch(ex){try{const c=new BroadcastChannel("xc-worker-err");c.postMessage({message:String(ex?.message||ex),stack:String(ex?.stack||""),pthread:Module["_pthread_self"]?.()|0});c.close()}catch{}Module["__emscripten_thread_crashed"]?.();throw ex}'
for f in glob.glob(sys.argv[1] + '/dotnet.native.worker*.mjs'):
    p = pathlib.Path(f)
    s = p.read_text()
    if needle in s:
        p.write_text(s.replace(needle, repl, 1))
        print('iospub: instrumented worker crash stack in', p.name)
PY

python3 "$ROOT/tools/stamp.py" "$OUT/wwwroot"
echo "iospub done in $(( $(date +%s) - start ))s -> $OUT/wwwroot"
