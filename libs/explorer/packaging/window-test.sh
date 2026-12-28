#!/usr/bin/env bash
# Test of the program's window: start it as people do, twice in a row, and
# check that the interface runs in the window each time (--check-window closes
# the window then, and fails if it stays blank) and on the same port. Needs a
# desktop to show a window on. With the program of an earlier release as second
# argument, that one is opened first, so that the web view may keep its pages.
#
#     packaging/window-test.sh dist/cfabric-browser/cfabric-browser [earlier program]

set -u
program=$1
earlier=${2:-}
out=$(mktemp)

fail() {
  echo "FAIL: $*"
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::error title=Window test::$*"
  cat "$out"
  log=$HOME/.cfabric/logs/cfabric-browser.log
  [ -f "$log" ] && { echo "--- $log"; tail -40 "$log"; }
  exit 1
}

if [ -n "$earlier" ]; then
  "$earlier" > "$out" 2>&1 &
  pid=$!
  sleep 25
  kill "$pid" 2> /dev/null
  wait "$pid" 2> /dev/null
  echo "opened the earlier version"
fi

for time in first second; do
  "$program" --check-window > "$out" 2>&1 &
  pid=$!
  # a watchdog, should the window hang (macOS has no timeout command)
  (sleep 120 && kill "$pid") > /dev/null 2>&1 &
  watchdog=$!
  wait "$pid" || fail "the window stayed blank, or the program crashed, the $time time"
  kill "$watchdog" 2> /dev/null
  log=$HOME/.cfabric/logs/cfabric-browser.log
  grep -hq "Loading the interface again" "$out" $([ -f "$log" ] && echo "$log") &&
    fail "the window was blank at first the $time time"
  # the web storage (settings, workspaces) belongs to the port
  grep -hq ":8107/" "$out" $([ -f "$log" ] && echo "$log") ||
    fail "not on port 8107 the $time time"
  echo "the interface runs in the window ($time time)"
done
echo "PASS"
