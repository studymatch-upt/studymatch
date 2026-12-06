#!/usr/bin/env bash
# StudyMatch Q&A session: opens a tmux session called "demo" with one tab per part
# of the project, so anyone can jump to it with a mouse click.
#
#   ./qs-demo.sh            create the session (or go back to it if it already exists)
#   tmux kill-session -t demo   close everything, to start fresh next time
#
# MySQL, the backend and the app are started by qs-restart.sh, which must sit in the
# same folder as this script.

REPO="${REPO:-$HOME/Projects/QS/studymatch}"
SESSION=demo
VIEW="nvim"
FRONTEND=mobile/src # the app on the slides. The Sprint 1 web prototype is frontend/src.
HINTS="$HOME/.config/qs-demo"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if tmux has-session -t "$SESSION" 2>/dev/null; then
  exec tmux attach -t "$SESSION"
fi
cd "$REPO" || { echo "Repo not found at $REPO"; exit 1; }

mkdir -p "$HINTS"
cat > "$HINTS/help.txt" <<'EOF'
 STUDYMATCH - HOW TO GET AROUND
 ==============================

 TABS (the bar at the bottom)
   Click a tab with the mouse, or press Ctrl+b, let go, then the tab's number.
   Ctrl+b then w     shows a list of all tabs: pick one with the arrows + Enter.
   Mouse wheel       scrolls. Press q to stop scrolling.

   0 help       this page
   1 db         MySQL, ready for queries (hints at the top of that tab)
   2 backend    Java code: controller, service, repository, model, dto, seed...
   3 frontend   the mobile app (React Native)
   4 tests      unit and integration tests
   5 script     scripts/api-smoke-test.sh, the script that calls every endpoint
   6 pom        pom.xml: Java version, Spring Boot, dependencies
   7 config     application.yml (left) and docker-compose.yml (right)
   8 run        the backend running. Hibernate prints every SQL query here
   9 app        the Expo app: scan its QR code with the phone
  10 shell      a terminal with ready-made commands (curl, git, tests)
                (tab 10: click it, or use Ctrl+b then w)

 RESTART EVERYTHING BEFORE A DEMO (from any terminal, e.g. tab 10)
   ~/qs-restart.sh            MySQL, backend and app, keeping the data
   ~/qs-restart.sh --fresh    same, with a clean database (demo data again)

 IN NVIM (the code viewer)
   arrows       move around
   Enter        open the folder or file under the cursor
   -            go up one folder
   :Ex  Enter   back to the file list from inside a file
   /word Enter  search; n jumps to the next match
   i            start typing; Esc stops typing
   :w  Enter    save        :q  Enter  close (Esc first if nothing happens)
   If nvim closes, type  nvim .  and Enter to reopen it.

 DON'T PRESS
   Ctrl+b then x or &     they close a pane or a whole tab
   Ctrl+b then d          leaves tmux (it keeps running): come back with
                          tmux attach -t demo
EOF

cat > "$HINTS/db.txt" <<'EOF'
 MySQL - end every command with ;     leave with: exit
   SHOW TABLES;
   DESCRIBE enrollment;
   SELECT * FROM app_user;
   SELECT * FROM enrollment WHERE student_id = 3;      -- Carla's grades
   SELECT * FROM course_unit_competency_weight;

EOF

cat > "$HINTS/shell.txt" <<'EOF'
 READY-MADE COMMANDS (copy one, paste with Ctrl+Shift+v, press Enter)

 The API (backend must be running in tab 8):
   curl -s localhost:8080/api/students/3/profile | python3 -m json.tool
   curl -s localhost:8080/api/students/3/enrollments | python3 -m json.tool
   curl -s localhost:8080/api/course-units | python3 -m json.tool
   curl -s localhost:8080/actuator/health

 Tests:
   (cd backend && ./mvnw test)

 Git history:
   git log --oneline --graph -20

 Restart MySQL + backend + app:   ~/qs-restart.sh     (clean data: --fresh)

 Careful: ./scripts/api-smoke-test.sh WIPES the database and needs the
 backend stopped first (Ctrl+c in tab 8).

EOF

tmux new-session -d -s "$SESSION" -n help -c "$REPO" "bash -c 'clear; cat $HINTS/help.txt; exec bash'"
tmux set -t "$SESSION" mouse on   # click tabs, scroll with the wheel
tmux set -s escape-time 10        # makes Esc instant in nvim

tab() {  # tab <name> <folder> <command>
  tmux new-window -t "$SESSION" -n "$1" -c "$2" "bash -c '$3; exec bash'"
}

tab db       "$REPO" "echo Waiting for qs-restart.sh..."
tab backend  "$REPO/backend/src/main/java/com/qs/groupmatcher" "$VIEW ."
tab frontend "$REPO/$FRONTEND" "$VIEW ."
tab tests    "$REPO/backend/src/test/java/com/qs/groupmatcher" "$VIEW ."
tab script   "$REPO/scripts" "$VIEW api-smoke-test.sh"
tab pom      "$REPO/backend" "$VIEW pom.xml"
tab config   "$REPO" "$VIEW -O backend/src/main/resources/application.yml docker-compose.yml"
tab run      "$REPO/backend" "echo Waiting for qs-restart.sh..."
tab app      "$REPO/mobile" "echo Waiting for qs-restart.sh..."
tab shell    "$REPO" "clear; cat $HINTS/shell.txt"

bash "$HERE/qs-restart.sh"   # starts MySQL, the backend and the app in tabs db, run and app
tmux select-window -t "$SESSION:help"
exec tmux attach -t "$SESSION"
