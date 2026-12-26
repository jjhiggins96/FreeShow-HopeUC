#!/bin/sh
# Fails if any program or library in a Mac app can't run on the given chip.
# Usage: checkArch.sh <path to .app> <arm64|x64>
app="$1"
arch="$2"
[ "$arch" = "x64" ] && arch="x86_64"

list=$(mktemp)
find "$app" -type f \( -perm -u+x -o -name "*.node" -o -name "*.dylib" \) -print0 | while IFS= read -r -d '' file; do
    # scripts, and files for Windows and Linux, are not Mac binaries
    archs=$(lipo -archs "$file" 2>/dev/null) || continue
    case " $archs " in
        *" $arch "*) echo "ok     $archs  ${file#"$app"/}" ;;
        *) echo "WRONG  $archs  ${file#"$app"/}" ;;
    esac
done > "$list"

cat "$list"
grep -q "^ok .*Contents/MacOS/" "$list" || { echo "The app itself was not found"; exit 1; }
! grep -q "^WRONG" "$list"
