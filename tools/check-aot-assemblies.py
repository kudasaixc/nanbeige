"""Check the module IDs in a mixed-AOT publish before stamping its assets."""
from pathlib import Path
import struct
import sys


def guid_heap(path):
    # Webcil carries the original CLI metadata streams. Comparing the complete
    # GUID heap includes the MVID without assuming a fixed PE or WASM offset.
    data = path.read_bytes()
    start = data.find(b'BSJB')
    while start >= 0:
        if data[start + 4:start + 12] == b'\x01\0\x01\0\0\0\0\0':
            length, = struct.unpack_from('<I', data, start + 12)
            pos = start + 16 + length
            _, streams = struct.unpack_from('<HH', data, pos)
            pos += 4
            for _ in range(streams):
                offset, size = struct.unpack_from('<II', data, pos)
                name_end = data.index(b'\0', pos + 8)
                if data[pos + 8:name_end] == b'#GUID' and size >= 16:
                    return data[start + offset:start + offset + size]
                pos = (name_end + 4 - start) // 4 * 4 + start
        start = data.find(b'BSJB', start + 4)
    raise ValueError(f'No CLI GUID heap in {path.name}')


def check(inputs, assets):
    count = 0
    errors = []
    for assembly in sorted(inputs.glob('*.dll')):
        if assembly.name == 'aot-instances.dll':
            continue  # native-only generic instantiations
        candidates = list(assets.glob(assembly.stem + '.??????????.wasm'))
        if len(candidates) != 1 or guid_heap(assembly) != guid_heap(candidates[0]):
            errors.append(assembly.name)
        count += 1
    if errors or not count:
        raise SystemExit('Missing, duplicate or stale Webcil assets for ' + (', '.join(errors) or 'empty input directory'))
    print(f'aotpub: verified module IDs for {count} assemblies')


if __name__ == '__main__':
    check(Path(sys.argv[1]), Path(sys.argv[2]))
