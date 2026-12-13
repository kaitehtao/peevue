#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
temp=$(mktemp -d)
trap 'rm -f "$temp/test.jpg" "$temp/contract"; rmdir "$temp"' EXIT
sips -s format jpeg ios/PEEVUE/PEEVUE/Assets.xcassets/AppIcon.appiconset/Icon.png --out "$temp/test.jpg" >/dev/null
swiftc ios/PEEVUE/PEEVUE/Community.swift ios/ContractTests/main.swift -o "$temp/contract"
"$temp/contract" "$temp/test.jpg" | node --experimental-strip-types ios/ContractTests/validate.mjs
