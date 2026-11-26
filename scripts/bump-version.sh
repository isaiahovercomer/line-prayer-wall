#!/bin/sh
# 改版時（commit 之前）執行一次，版本號採語意化版本 vX.Y.Z：
#   sh scripts/bump-version.sh          新功能 → 次版號 +1（1.12.0 → 1.13.0）
#   sh scripts/bump-version.sh patch    修正、小調整 → 修訂號 +1（1.12.0 → 1.12.1）
#   sh scripts/bump-version.sh major    大改版 → 主版號 +1（1.12.0 → 2.0.0）
# 會一起更新：index.html 的版本號與日期（台北時間）、move.html 頁尾、sw.js 的快取名稱
cd "$(dirname "$0")/.."
KIND=${1:-minor}
CUR=$(grep -o "const APP_VERSION = '[0-9.]*'" index.html | grep -o "[0-9][0-9.]*")
MA=$(echo "$CUR" | cut -d. -f1); MI=$(echo "$CUR" | cut -d. -f2); PA=$(echo "$CUR" | cut -d. -f3)
case "$KIND" in
  major) MA=$((MA + 1)); MI=0; PA=0 ;;
  patch) PA=$((PA + 1)) ;;
  *) MI=$((MI + 1)); PA=0 ;;
esac
NEW="$MA.$MI.$PA"; D=$(TZ=Asia/Taipei date +%Y/%m/%d)
sed -i -E "s/const APP_VERSION = '[0-9.]+'/const APP_VERSION = '$NEW'/; s#const APP_DATE = '[0-9/]+'#const APP_DATE = '$D'#" index.html
sed -i -E "s#(<span id=\"app-ver\">[^<]* )v[0-9.]+（[0-9/]+）#\1v$NEW（$D）#" move.html
sed -i -E "s/^const CACHE = '([a-z-]+)-v[^']*'/const CACHE = '\1-v$NEW'/" sw.js
echo "v$NEW（$D）"
