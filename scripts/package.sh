#!/bin/sh

set -eu

PROJECT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VERSION=$(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' "$PROJECT_DIR/manifest.json" | head -n 1)
OUTPUT_DIR="$PROJECT_DIR/dist"
OUTPUT_FILE="$OUTPUT_DIR/better-x-v$VERSION.zip"

mkdir -p "$OUTPUT_DIR"
rm -f "$OUTPUT_FILE"

# Intent：显式列出商店包所需文件，避免把源码仓库中的测试、文档或本地配置意外上传到 Chrome Web Store。
cd "$PROJECT_DIR"
zip -qr "$OUTPUT_FILE" \
  manifest.json \
  popup.html \
  PRIVACY.md \
  images/icon-16.png \
  images/icon-32.png \
  images/icon-48.png \
  images/icon-128.png \
  images/icon-master.svg \
  scripts/settings.js \
  scripts/timeline-bridge.js \
  scripts/content.js \
  scripts/unread.js \
  scripts/popup.js \
  styles/content.css \
  styles/popup.css

echo "$OUTPUT_FILE"
