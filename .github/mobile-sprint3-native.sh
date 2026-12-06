set -euo pipefail
output=$RUNNER_TEMP
java -jar backend/target/group-matcher-0.0.1-SNAPSHOT.jar --spring.profiles.active=demo > "$output/studymatch-demo-backend.log" 2>&1 &
backend_pid=$!
python3 .github/mobile-sprint3-native.py --proxy > "$output/studymatch-matching-proxy.log" 2>&1 &
proxy_pid=$!
(cd mobile && EXPO_PUBLIC_STUDYMATCH_API_URL=http://10.0.2.2:8082 EXPO_NO_TELEMETRY=1 npx expo start --go --android --localhost --port 8081) > "$output/studymatch-metro.log" 2>&1 &
metro_pid=$!
cleanup() {
  local status=$?
  if [[ $status != 0 ]]; then
    adb exec-out screencap -p > "$output/studymatch-android.png" || true
    tail -n 65 "$output/studymatch-demo-backend.log" "$output/studymatch-metro.log" || true
    adb logcat -d -s ReactNativeJS AndroidRuntime | tail -n 100 || true
  fi
  kill "$backend_pid" "$metro_pid" "$proxy_pid" 2>/dev/null || true
}
trap cleanup EXIT
for attempt in {1..100}; do
  if curl --silent --fail --max-time 2 http://127.0.0.1:8080/actuator/health > /dev/null; then break; fi
  sleep 1
done
curl --silent --show-error --fail http://127.0.0.1:8080/actuator/health
adb reverse tcp:8081 tcp:8081
adb shell settings put secure show_ime_with_hard_keyboard 1
adb shell input keyevent 82
for attempt in {1..120}; do
  if grep -Fq 'Android Bundled' "$output/studymatch-metro.log"; then break; fi
  kill -0 "$metro_pid" || exit 1
  sleep 1
done
grep -F 'Android Bundled' "$output/studymatch-metro.log"
python3 .github/mobile-sprint3-native.py
