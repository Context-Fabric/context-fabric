#!/usr/bin/env bash
# Test of the user's own corpora in the standalone program: start it as a server
# (no window) with an empty home folder, open a corpus from a folder (with a
# space and an accent in its path), check what the program says works with it,
# read and search it, and start again to see that it is remembered. A folder
# without a corpus must be refused with a message. Needs bash and curl, and no
# network.
#
#     packaging/own-test.sh dist/cfabric-browser/cfabric-browser tests/fixtures/display_corpus

set -u
program=$1
corpus=$2
port=${3:-8199}
api=http://127.0.0.1:$port/api

home=$(mktemp -d)
folder="$home/my téxts/letters"
mkdir -p "$folder/tf/1.0" "$home/empty"
cp "$corpus"/tf/1.0/*.tf "$folder/tf/1.0/"
shown=$folder
empty=$home/empty
if command -v cygpath > /dev/null; then
  # Git Bash on Windows: the program finds the home folder by USERPROFILE, and
  # needs Windows paths
  export USERPROFILE=$(cygpath -w "$home")
  shown=$(cygpath -m "$folder")
  empty=$(cygpath -m "$empty")
fi
export HOME=$home

stop() {
  if [ -r "/proc/$pid/winpid" ]; then
    taskkill //F //T //PID "$(cat "/proc/$pid/winpid")" > /dev/null
  else
    kill "$pid" 2>/dev/null
  fi
  wait "$pid" 2>/dev/null
}

fail() {
  echo "FAIL: $*"
  [ -n "${GITHUB_ACTIONS:-}" ] && echo "::error title=Own corpora test::$*"
  log=$home/.cfabric/logs/cfabric-browser.log
  [ -f "$log" ] && { echo "--- $log"; tail -40 "$log"; }
  stop
  exit 1
}

start_program() {
  "$program" --no-window --no-open --port "$port" &
  pid=$!
  local start
  start=$(date +%s)
  until curl -s -o /dev/null "$api/own"; do
    kill -0 "$pid" 2>/dev/null || fail "the program stopped"
    [ $(($(date +%s) - start)) -gt 120 ] && fail "no answer after 120 s"
    sleep 1
  done
  echo "server answers after $(($(date +%s) - start)) s"
}

# from a file, so that the accent arrives as UTF-8 on Windows too
add() {
  printf '{"folder":"%s"}' "$1" > "$home/request.json"
  curl -s -X POST "$api/own" -H 'content-type: application/json' --data-binary "@$home/request.json"
}

opened() {
  local start
  start=$(date +%s)
  until entry=$(curl -s "$api/own") && ! echo "$entry" | grep -q '"state":"running"'; do
    [ $(($(date +%s) - start)) -gt 60 ] && fail "opening did not finish in 60 s"
    sleep 1
  done
  echo "$entry" | grep -q '"state":"done"' || fail "opening failed: ${entry:0:600}"
}

start_program
curl -s "$api/own" | grep -q '"enabled":true' || fail "own corpora are not offered"
add "$empty" | grep -q 'no Text-Fabric corpus' || fail "an empty folder is not refused with a message"

answer=$(add "$shown")
echo "$answer" | grep -q '"name":"letters"' || fail "not added: ${answer:0:600}"
opened
echo "$entry" | grep -q 'You can read it by book, chapter and verse' || fail "no check: ${entry:0:600}"
# the fixture's book is called Alpha Book
echo "$entry" | grep -q 'none of its book names is known' || fail "it doesn't say why it can't be lined up"
curl -s "$api/corpora/letters" | grep -q '"script":"Greek"' || fail "the corpus is not among the others"

job=$(curl -s -X POST "$api/corpora/letters/search" \
  -H 'content-type: application/json' -d '{"template":"word"}' |
  grep -oE '"id":"[^"]+"' | cut -d'"' -f4)
[ -n "$job" ] || fail "search not started"
start=$(date +%s)
until status=$(curl -s "$api/searches/$job") &&
  echo "$status" | grep -qE '"state":"(done|failed|timeout|cancelled)"'; do
  [ $(($(date +%s) - start)) -gt 60 ] && fail "search did not finish"
  sleep 1
done
echo "$status" | grep -q '"count":12' || fail "search: $status"
echo "opened, checked and searched"
stop

start_program
curl -s "$api/own" | grep -q '"name":"letters"' || fail "not remembered"
curl -s -o /dev/null -X POST "$api/own/letters"
opened
curl -s -X DELETE "$api/own/letters" | grep -q '"removed":true' || fail "could not take it off the list"
[ -f "$folder/tf/1.0/otype.tf" ] || fail "its files are gone"
echo "remembered, opened again and taken off the list"

stop
rm -rf "$home"
echo "OK"
