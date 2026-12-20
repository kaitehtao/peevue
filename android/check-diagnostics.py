"""Check release diagnostics in the exact AAB before uploading to Play."""
import sys
from pathlib import Path
from zipfile import ZipFile

bundle = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent / "app/build/outputs/bundle/release/app-release.aab"
mapping = "BUNDLE-METADATA/com.android.tools.build.obfuscation/proguard.map"
symbols = "BUNDLE-METADATA/com.android.tools.build.debugsymbols/"
with ZipFile(bundle) as archive:
    entries = {i.filename: i.file_size for i in archive.infolist() if i.file_size}
    if mapping not in entries:
        sys.exit("Missing R8 mapping. Check release minification before uploading.")
    print("Embedded R8 mapping:", entries[mapping], "bytes")
    native = [name.split("/lib/", 1)[1] for name in entries if "/lib/" in name and name.endswith(".so")]
    # Ensure removal of the unused JNI bridge also removed every loader.
    if not any(name.endswith("/libandroidx.graphics.path.so") for name in native):
        for name in entries:
            if name.endswith(".dex"):
                dex = archive.read(name)
                if any(key in dex for key in (b"androidx.graphics.path", b"Landroidx/graphics/path/", b"internalConicToQuadratics", b"createInternalPathIterator")):
                    sys.exit("AndroidX graphics-path references remain. Restore the library before release.")
    missing = [name for name in native if not any(symbols + name + ext in entries for ext in (".sym", ".dbg"))]
    print("Native debug files:", len(native) - len(missing), "of", len(native))
    for name in missing:
        print("Missing native symbols:", name)
    if missing:
        sys.exit("Native symbols incomplete. Use the exact library build's symbols. Never reuse a different release's files.")
