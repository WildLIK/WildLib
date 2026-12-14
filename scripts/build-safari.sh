#!/usr/bin/env bash
# Requires macOS and Xcode. Generates an unsigned development package only.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
OUT="$ROOT/safari-build"
mkdir -p "$OUT/project" "$OUT/package/Payload" "$OUT/dist"
EXT="$(node scripts/build-mobile.cjs --safari)"
if xcrun --find safari-web-extension-packager >/dev/null 2>&1; then
  TOOL=safari-web-extension-packager
else
  TOOL=safari-web-extension-converter
fi
xcrun "$TOOL" "$EXT" --project-location "$OUT/project" \
  --app-name "WildLib Safari" --bundle-identifier com.wildlik.wildlib.safari \
  --ios-only --swift --copy-resources --no-open --no-prompt
PROJECT="$(find "$OUT/project" -name '*.xcodeproj' -print -quit)"
test -n "$PROJECT"
xcodebuild -project "$PROJECT" -list -json > "$OUT/schemes.json"
SCHEME="$(python3 - "$OUT/schemes.json" <<'PY'
import json, sys
schemes = json.load(open(sys.argv[1]))["project"]["schemes"]
apps = [s for s in schemes if "extension" not in s.lower() and "test" not in s.lower()]
if len(apps) != 1:
    raise SystemExit("Cannot select a unique iOS app scheme: " + repr(schemes))
print(apps[0])
PY
)"
xcodebuild -project "$PROJECT" -scheme "$SCHEME" -sdk iphoneos \
  -destination 'generic/platform=iOS' -configuration Debug \
  -derivedDataPath "$OUT/derived" \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO \
  IPHONEOS_DEPLOYMENT_TARGET=15.0 build
APP="$(find "$OUT/derived/Build/Products/Debug-iphoneos" -maxdepth 1 -name '*.app' -print -quit)"
test -n "$APP"
python3 - "$APP" <<'PY'
import json, pathlib, plistlib, sys
app = pathlib.Path(sys.argv[1])
assert (app / "Info.plist").is_file(), "Missing containing app"
extensions = list((app / "PlugIns").glob("*.appex"))
assert len(extensions) == 1, "Missing Safari extension"
ext = extensions[0]
info = plistlib.loads((ext / "Info.plist").read_bytes())
assert info["NSExtension"]["NSExtensionPointIdentifier"] == "com.apple.Safari.web-extension"
manifests = list(ext.rglob("manifest.json"))
assert len(manifests) == 1, "Missing extension manifest"
manifest = json.loads(manifests[0].read_text())
for script in manifest["content_scripts"][0]["js"]:
    assert (manifests[0].parent / script).is_file(), "Missing script: " + script
print("Verified containing app, Safari app extension, and packaged scripts.")
PY
ditto "$APP" "$OUT/package/Payload/$(basename "$APP")"
(cd "$OUT/package" && zip -q -r "$OUT/dist/WildLib-Safari-0.1.0-unsigned.ipa" Payload)
shasum -a 256 "$OUT/dist/"*.ipa
