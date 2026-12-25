#!/bin/zsh
# Tạo biểu tượng "Cốc Cốc (quét ĐRL)" trong ~/Applications: mở Cốc Cốc kèm công tắc để cửa sổ quét ĐRL bị che vẫn quét được.
# Công tắc chỉ ăn khi Cốc Cốc chưa mở: đang mở sẵn thì biểu tượng hỏi có tắt Cốc Cốc rồi mở lại không.
# Biến AppleScript không được tên "running" (trùng thuộc tính sẵn có, lỗi -10006).
set -e
APP="$HOME/Applications/Cốc Cốc (quét ĐRL).app"
FLAGS="--disable-features=MacWebContentsOcclusion --disable-backgrounding-occluded-windows"
mkdir -p "$HOME/Applications"
rm -rf "$APP"
osacompile -o "$APP" -e "
set flags to \"$FLAGS\"
set procList to (do shell script \"ps -Ao command= | grep 'CocCoc.app/Contents/MacOS/CocCoc' | grep -v grep || true\")
if procList is not \"\" and procList does not contain \"MacWebContentsOcclusion\" then
  display dialog \"Cốc Cốc đang mở nhưng chưa bật quét phía sau. Tắt Cốc Cốc rồi mở lại? (Các tab đang mở sẽ đóng.)\" buttons {\"Để sau\", \"Mở lại\"} default button \"Mở lại\"
  if button returned of result is \"Để sau\" then return
  tell application \"CocCoc\" to quit
  repeat 30 times
    if (do shell script \"pgrep -x CocCoc || true\") is \"\" then exit repeat
    delay 0.5
  end repeat
end if
do shell script \"open -a CocCoc --args \" & flags
"
ICON=$(ls /Applications/CocCoc.app/Contents/Resources/*.icns 2>/dev/null | head -1)
[ -n "$ICON" ] && cp "$ICON" "$APP/Contents/Resources/applet.icns" && touch "$APP"
echo "Đã tạo: $APP"
