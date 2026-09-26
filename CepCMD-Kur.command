#!/bin/bash
set -euo pipefail

# Local installer. Uses only tools shipped with macOS. No sudo, persistence
# agent, Gatekeeper change, downloaded script execution, or npm is needed.
SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
ELECTRON_VERSION="44.2.0"
APP_VERSION="1.0.0"
BUILD_DIR=""

pause_on_error() {
  local result=$?
  if [ -n "$BUILD_DIR" ] && [ -d "$BUILD_DIR" ]; then /bin/rm -rf "$BUILD_DIR"; fi
  if [ "$result" -ne 0 ]; then
    echo ""
    echo "Kurulum tamamlanamadı. Yukarıdaki hata mesajını kontrol et."
    echo "Güvenlik ayarlarında değişiklik yapılmadı."
    if [ -t 0 ]; then read -r -p "Pencereyi kapatmak için Enter: " ignored || true; fi
  fi
}
trap pause_on_error EXIT

if [ "$(uname -s)" != "Darwin" ]; then
  echo "Bu kurulum dosyası macOS içindir."
  exit 1
fi

MAC_VERSION="$(sw_vers -productVersion)"
if [ "${MAC_VERSION%%.*}" -lt 13 ]; then
  echo "CepCMD için macOS 13 Ventura veya daha yenisi gerekiyor."
  echo "Bu Mac’in sürümü: $MAC_VERSION"
  exit 1
fi

if [ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || true)" = "1" ]; then
  APP_ARCH="arm64"
else
  case "$(uname -m)" in
    arm64) APP_ARCH="arm64" ;;
    x86_64) APP_ARCH="x64" ;;
    *) echo "Bu işlemci mimarisi desteklenmiyor."; exit 1 ;;
  esac
fi

for source in package.json main.cjs core.cjs preload.cjs index.html renderer.js style.css chat-glass.css trayTemplate.png; do
  if [ ! -f "$SOURCE_DIR/app/$source" ]; then
    echo "Paket eksik: app/$source. ZIP dosyasının tamamını çıkartıp yeniden dene."
    exit 1
  fi
done

TARGET_PARENT="$HOME/Applications"
TARGET_APP="$TARGET_PARENT/CepCMD.app"
/bin/mkdir -p "$TARGET_PARENT"

if [ -e "$TARGET_APP" ]; then
  echo "CepCMD zaten var: $TARGET_APP"
  echo "Mevcut uygulamanın üzerine yazılmadı."
  /usr/bin/open "$TARGET_APP"
  exit 0
fi

echo "CepCMD kuruluyor · macOS $MAC_VERSION · $APP_ARCH"
echo "İlk kurulumda Electron $ELECTRON_VERSION resmi GitHub deposundan indirilir."
echo "İnternet hızına göre birkaç dakika sürebilir."

BUILD_DIR="$(/usr/bin/mktemp -d "$TARGET_PARENT/.cepcmd-build.XXXXXX")"
ARCHIVE="electron-v${ELECTRON_VERSION}-darwin-${APP_ARCH}.zip"
RELEASE_URL="https://github.com/electron/electron/releases/download/v${ELECTRON_VERSION}"

/usr/bin/curl --fail --location --proto '=https' --proto-redir '=https' \
  --tlsv1.2 --retry 2 --connect-timeout 30 --max-time 1200 \
  --output "$BUILD_DIR/$ARCHIVE" "$RELEASE_URL/$ARCHIVE"
/usr/bin/curl --fail --location --proto '=https' --proto-redir '=https' \
  --tlsv1.2 --retry 2 --connect-timeout 30 --max-time 120 \
  --output "$BUILD_DIR/SHASUMS256.txt" "$RELEASE_URL/SHASUMS256.txt"

EXPECTED_HASH="$(/usr/bin/awk -v name="$ARCHIVE" '$2 == name || $2 == "*" name {print $1}' "$BUILD_DIR/SHASUMS256.txt")"
ACTUAL_HASH="$(/usr/bin/shasum -a 256 "$BUILD_DIR/$ARCHIVE" | /usr/bin/awk '{print $1}')"
if [ "${#EXPECTED_HASH}" -ne 64 ] || [ "$EXPECTED_HASH" != "$ACTUAL_HASH" ]; then
  echo "İndirilen dosyanın SHA-256 doğrulaması başarısız. Kurulum durduruldu."
  exit 1
fi

echo "İndirme doğrulandı. Uygulama hazırlanıyor…"
/usr/bin/ditto -x -k "$BUILD_DIR/$ARCHIVE" "$BUILD_DIR/runtime"
BUNDLE="$BUILD_DIR/runtime/Electron.app"
RESOURCES="$BUNDLE/Contents/Resources"
if [ ! -d "$BUNDLE" ]; then echo "Electron uygulama paketi bulunamadı."; exit 1; fi
/bin/mkdir -p "$RESOURCES/app"
/usr/bin/ditto "$SOURCE_DIR/app" "$RESOURCES/app"
/bin/rm -f "$RESOURCES/default_app.asar"

PLIST_TOOL="/usr/libexec/PlistBuddy"
set_plist_string() {
  "$PLIST_TOOL" -c "Set :$2 $3" "$1" 2>/dev/null || \
    "$PLIST_TOOL" -c "Add :$2 string $3" "$1"
}

set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleName "CepCMD"
set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleDisplayName "CepCMD"
set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleIdentifier "local.cepcmd.desktop"
set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleShortVersionString "$APP_VERSION"
set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleVersion "$APP_VERSION"
set_plist_string "$BUNDLE/Contents/Info.plist" LSMinimumSystemVersion "13.0"

if [ -f "$SOURCE_DIR/assets/CepCMD.icns" ]; then
  /bin/cp "$SOURCE_DIR/assets/CepCMD.icns" "$RESOURCES/CepCMD.icns"
  set_plist_string "$BUNDLE/Contents/Info.plist" CFBundleIconFile "CepCMD.icns"
fi

# Rebrand bundle identifiers; keep helper executable names expected by Electron.
for helper in "$BUNDLE"/Contents/Frameworks/Electron\ Helper*.app; do
  [ -d "$helper" ] || continue
  helper_name="$(/usr/bin/basename "$helper" .app)"
  helper_suffix="${helper_name#Electron Helper}"
  helper_id="$(echo "$helper_name" | /usr/bin/tr -cd '[:alnum:]' | /usr/bin/tr '[:upper:]' '[:lower:]')"
  set_plist_string "$helper/Contents/Info.plist" CFBundleName "CepCMD Helper$helper_suffix"
  set_plist_string "$helper/Contents/Info.plist" CFBundleDisplayName "CepCMD Helper$helper_suffix"
  set_plist_string "$helper/Contents/Info.plist" CFBundleIdentifier "local.cepcmd.desktop.$helper_id"
done

# Local ad-hoc signing is needed after adding resources to the downloaded app.
# This is not Developer ID signing or notarization and changes no OS policy.
/usr/bin/codesign --force --deep --sign - --preserve-metadata=entitlements "$BUNDLE"
/usr/bin/codesign --verify --deep --strict "$BUNDLE"
/bin/mv "$BUNDLE" "$TARGET_APP"

echo ""
echo "CepCMD hazır: $TARGET_APP"
echo "Aç / gizle: Option + 1"
echo "Çıkış: Command + Q"
/usr/bin/open "$TARGET_APP"

