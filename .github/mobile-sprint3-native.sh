set -euo pipefail
output=$RUNNER_TEMP
java -jar backend/target/group-matcher-0.0.1-SNAPSHOT.jar --spring.profiles.active=demo > "$output/studymatch-demo-backend.log" 2>&1 &
backend_pid=$!
(cd mobile && EXPO_PUBLIC_STUDYMATCH_API_URL=http://10.0.2.2:8080 EXPO_DEBUG=1 EXPO_NO_TELEMETRY=1 npx --no-install expo start --go --localhost --offline --port 8081) > "$output/studymatch-metro.log" 2>&1 &
metro_pid=$!
cleanup() {
  local status=$?
  if [[ $status != 0 ]]; then
    adb exec-out screencap -p > "$output/studymatch-android.png" || true
    tail -n 65 "$output/studymatch-demo-backend.log" "$output/studymatch-metro.log" || true
    adb logcat -d -s ReactNativeJS AndroidRuntime | tail -n 100 || true
  fi
  kill "$backend_pid" "$metro_pid" 2>/dev/null || true
}
trap cleanup EXIT
for server in http://127.0.0.1:8080/actuator/health http://127.0.0.1:8081/status; do
  for attempt in {1..90}; do
    if curl --silent --fail --max-time 2 "$server" > /dev/null; then break; fi
    sleep 1
  done
  curl --silent --show-error --fail "$server"
done
apk_dir=$(mktemp -d "$output/expo-go.XXXXXX")
(cd "$apk_dir" && npx --yes expo-go download android 58)
apk=$(find "$apk_dir" -maxdepth 1 -type f -name '*.apk' -print -quit)
test -n "$apk"
adb install -r "$apk"
adb reverse tcp:8081 tcp:8081
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell input keyevent 82
adb shell am start -a android.intent.action.VIEW -d exp://127.0.0.1:8081 -p host.exp.exponent
python3 .github/mobile-sprint3-native.py
