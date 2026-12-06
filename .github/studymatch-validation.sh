set -euo pipefail
repo=$PWD
container=studymatch-validation-mysql
work=$RUNNER_TEMP
app_pid=
status=0

stop_app() {
  if [[ -n "$app_pid" ]]; then
    kill "$app_pid" 2>/dev/null || true
    wait "$app_pid" 2>/dev/null || true
    app_pid=
  fi
}

cleanup() {
  local result=$?
  if [[ $result != 0 ]]; then
    for log in "$work"/studymatch-app-*.log; do
      if [[ -f "$log" ]]; then tail -100 "$log"; fi
    done
    docker logs --tail 75 "$container" || true
  fi
  stop_app
  docker rm -f "$container" >/dev/null 2>&1 || true
}
trap cleanup EXIT

mysql() {
  docker exec "$container" mysql -u root -psprint_validation_test -NBe "$1"
}

start_app() {
  local db=$1 log=$2
  shift 2
  DB_URL="jdbc:mysql://127.0.0.1:33306/$db?serverTimezone=UTC" \
    DB_USERNAME=studymatch_validation DB_PASSWORD=sprint_validation_app \
    java -jar "$repo/backend/target/group-matcher-0.0.1-SNAPSHOT.jar" \
      --server.address=127.0.0.1 --server.port=18080 "$@" > "$work/studymatch-app-$log.log" 2>&1 &
  app_pid=$!
  for attempt in {1..60}; do
    if curl --silent --fail --max-time 2 http://127.0.0.1:18080/actuator/health > /dev/null; then
      return
    fi
    kill -0 "$app_pid" || break
    sleep 1
  done
  return 1
}

tests() {
  printf '\nTesting PR #%s at %s\n' "$1" "$(git rev-parse HEAD)"
  if ! (cd backend && ./mvnw clean test); then
    status=1
  fi
  (cd backend && ./mvnw -B -DskipTests package)
}

docker run -d --name "$container" -p 127.0.0.1:33306:3306 \
  -e MYSQL_ROOT_PASSWORD=sprint_validation_test \
  -e MYSQL_DATABASE=studymatch_upgrade \
  -e MYSQL_USER=studymatch_validation -e MYSQL_PASSWORD=sprint_validation_app mysql:8.4
for attempt in {1..60}; do
  if mysql 'SELECT 1' > /dev/null 2>&1; then break; fi
  sleep 2
done
version=$(mysql 'SELECT VERSION()')
[[ "$version" == 8.4.* ]]
printf 'MySQL version: %s\n' "$version"
mysql "CREATE DATABASE studymatch_demo; GRANT ALL PRIVILEGES ON studymatch_demo.* TO 'studymatch_validation'@'%';"

git checkout --detach "$WEIGHTS_SHA"
tests 69
start_app studymatch_upgrade before-upgrade
python3 "$work/studymatch-http-checks.py" before-upgrade "$work/studymatch-legacy.json"
stop_app

git checkout --detach "$GENERATIONS_SHA"
tests 70
start_app studymatch_upgrade after-upgrade
python3 "$work/studymatch-http-checks.py" after-upgrade "$work/studymatch-legacy.json"
stop_app

start_app studymatch_demo demo --spring.profiles.active=demo
python3 "$work/studymatch-http-checks.py" demo "$work/studymatch-history.json"
stop_app
start_app studymatch_demo restart --spring.profiles.active=demo
python3 "$work/studymatch-http-checks.py" restart "$work/studymatch-history.json"
exit "$status"
