#!/usr/bin/env bash
# Stops MySQL, the backend and the Expo app, then starts them again in the tabs
# db, run and app of the "demo" tmux session, ready for a demo on the phone.
#
#   ./qs-restart.sh            restart everything, keeping the data; app for the phone (QR code)
#   ./qs-restart.sh --fresh    restart with a clean database: Flyway, Hibernate and the
#                              seeder rebuild it, so Carla and Diogo are back to the demo data
#   ./qs-restart.sh --web      app in the browser at http://localhost:8081 instead of the phone
#                              (the backend needs CORS allowed for http://localhost:8081)
#   Options can be combined: ./qs-restart.sh --fresh --web
#
# Keep it in the same folder as qs-demo.sh.

REPO="${REPO:-$HOME/Projects/QS/studymatch}"
SESSION=demo
HINTS="$HOME/.config/qs-demo"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
FRESH=0
WEB=0
for arg in "$@"; do
  case "$arg" in
    --fresh) FRESH=1 ;;
    --web) WEB=1 ;;
    *) echo "Unknown option: $arg (use --fresh and/or --web)"; exit 1 ;;
  esac
done

if ! tmux has-session -t "$SESSION" 2>/dev/null; then
  echo "No demo session yet: creating it with qs-demo.sh."
  exec bash "$HERE/qs-demo.sh"
fi
cd "$REPO" || { echo "Repo not found at $REPO"; exit 1; }

port_open() { (exec 3<>/dev/tcp/127.0.0.1/"$1") 2>/dev/null; }
port_pids() {  # process ids listening on a port (ss is standard on Ubuntu; lsof as a fallback)
  if command -v ss >/dev/null; then
    ss -ltnpH "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u
  elif command -v lsof >/dev/null; then
    lsof -t -iTCP:"$1" -sTCP:LISTEN 2>/dev/null
  fi
}
laptop_ip() {  # the address other devices on the network can reach
  ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}'
  [ "${PIPESTATUS[0]}" = 0 ] || hostname -I 2>/dev/null | awk '{print $1}'
}
backend_up() {
  if command -v curl >/dev/null; then curl -sf localhost:8080/actuator/health >/dev/null
  else port_open 8080; fi
}

# Runs <command> in tab <name>, replacing whatever was running there.
restart_tab() {  # restart_tab <name> <folder> <command>
  local cmd="bash -c '$3; exec bash'"
  if tmux list-windows -t "$SESSION" -F '#{window_name}' | grep -qx "$1"; then
    tmux respawn-window -k -t "$SESSION:$1" -c "$2" "$cmd"
  else
    tmux new-window -d -t "$SESSION" -n "$1" -c "$2" "$cmd"
  fi
}

echo "1/4 Stopping the app and the backend..."
for t in app run db; do
  restart_tab "$t" "$REPO" "echo Restarting..."
done
# Anything still listening on the backend (8080) or Expo (8081) ports,
# for example a backend started in another terminal.
for port in 8080 8081; do
  pids=$(port_pids "$port")
  [ -n "$pids" ] && kill $pids
done
for _ in $(seq 30); do
  port_open 8080 || port_open 8081 || break
  sleep 1
done

echo "2/4 Restarting MySQL..."
if [ "$FRESH" = 1 ]; then
  echo "    --fresh: deleting the database"
  docker compose down -v
else
  docker compose down
fi
docker compose up -d --wait || { echo "MySQL didn't start. Is Docker running?"; exit 1; }
restart_tab db "$REPO" "clear; cat $HINTS/db.txt 2>/dev/null; docker exec -it group-matcher-mysql mysql -ugroup_matcher -pgroup_matcher group_matcher"

echo "3/4 Starting the backend (the first start can take a minute)..."
restart_tab run "$REPO/backend" "./mvnw spring-boot:run -Dspring-boot.run.arguments=\"--spring.jpa.show-sql=true --spring.jpa.properties.hibernate.format_sql=true\""
for _ in $(seq 180); do
  backend_up && break
  sleep 1
done
backend_up || { echo "The backend didn't start within 3 minutes. Look at tab run for the error."; exit 1; }

echo "4/4 Starting the app..."
APP_ENV=""
if [ -z "$EXPO_PUBLIC_STUDYMATCH_API_URL" ] && [ ! -f mobile/.env.local ]; then
  if [ "$WEB" = 1 ]; then
    API=http://localhost:8080      # the browser runs on this laptop
  else
    IP=$(laptop_ip)
    [ -n "$IP" ] && API="http://$IP:8080"
  fi
  if [ -n "$API" ]; then
    APP_ENV="EXPO_PUBLIC_STUDYMATCH_API_URL=$API "
    echo "    the app will use the backend at $API"
  fi
fi
if [ "$WEB" = 1 ]; then
  # Web support isn't in mobile/package.json: install it for this run only (--no-save).
  restart_tab app "$REPO/mobile" "[ -d node_modules ] || npm ci; npm install --no-save react-native-web@~0.21.4 @expo/metro-runtime@~58.0.14 && ${APP_ENV}npx expo start --web"
else
  restart_tab app "$REPO/mobile" "[ -d node_modules ] || npm ci; ${APP_ENV}npm start"
fi

echo
echo "Ready. Backend: http://localhost:8080"
if [ "$WEB" = 1 ]; then
  echo "App: http://localhost:8081 in the browser (wait for tab app to say the web bundle is ready)."
else
  echo "Open tab app (click it, or Ctrl+b then w) and scan the QR code with the phone."
fi
