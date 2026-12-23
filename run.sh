#!/usr/bin/env bash
#
# run.sh — run EChineseZ in a tmux session and expose it through a Cloudflare tunnel,
# so it can be opened and installed on a phone over HTTPS.
#
#   ./run.sh                install dependencies if needed, build, serve the production
#                           build, open the tunnel, print the addresses
#   ./run.sh --no-tunnel    local only
#   ./run.sh --no-build     serve the existing dist/ without rebuilding
#   ./run.sh --dev          Vite dev server with hot reload (local only unless --tunnel)
#   ./run.sh --attach       attach to the tmux session once everything is up
#   ./run.sh --port 4180    use another local port
#
#   ./run.sh stop           stop the app and the tunnel (kills only this script's session)
#   ./run.sh restart        stop, then start again (accepts the same options)
#   ./run.sh status         what is running, and the addresses
#   ./run.sh url            print the public address only
#   ./run.sh logs           last lines of the app and tunnel windows
#   ./run.sh attach         attach to the tmux session (detach with Ctrl-b d)
#
# Environment:
#   PORT, SESSION                    local port and tmux session name
#   TUNNEL_NAME, TUNNEL_HOSTNAME     use a named Cloudflare tunnel (stable address)
#                                    instead of a quick tunnel with a random address
#
# The tmux session has three windows: "app" (the web server), "tunnel" (cloudflared)
# and "shell" (a free terminal in the project folder).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SESSION="${SESSION:-echinesez}"
RUN_DIR="$ROOT/.cache/run"            # .cache/ is git-ignored
TUNNEL_LOG="$RUN_DIR/tunnel.log"
STATE="$RUN_DIR/state"

MODE=preview      # preview | dev
TUNNEL=auto       # auto: on for preview, off for dev
BUILD=1
ATTACH=0
PORT_ARG="${PORT:-}"

# ---------------------------------------------------------------- helpers

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33mnote:\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31merror:\033[0m %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 is not installed. $2"; }

usage() { sed -n '3,27p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'; }

has_session() { tmux has-session -t "=$SESSION" 2>/dev/null; }

# Who is listening on a port, e.g. "node (pid 1234)". Empty when the port is free.
port_owner() {
  # lsof exits 1 when nothing listens; that must not stop the script (set -e, pipefail).
  { lsof -nP -iTCP:"$1" -sTCP:LISTEN 2>/dev/null || true; } | awk 'NR==2 { print $1 " (pid " $2 ")" }'
}

app_up() { curl -fsS -o /dev/null --max-time 2 "http://localhost:$PORT/"; }
port_free() { [ -z "$(port_owner "$1")" ]; }

# wait_for <seconds> <command...>: retry once a second until the command succeeds.
wait_for() {
  local limit=$1 i=0
  shift
  until "$@" >/dev/null 2>&1; do
    i=$((i + 1))
    [ "$i" -ge "$limit" ] && return 1
    sleep 1
  done
}

tunnel_url() {
  if [ -n "${TUNNEL_HOSTNAME:-}" ]; then
    printf 'https://%s\n' "$TUNNEL_HOSTNAME"
    return 0
  fi
  [ -f "$TUNNEL_LOG" ] || return 1
  grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' "$TUNNEL_LOG" 2>/dev/null \
    | grep -v '//api\.' | tail -1 | grep .
}

tunnel_connected() { grep -q 'Registered tunnel connection' "$TUNNEL_LOG" 2>/dev/null; }

# Type a command into a window of the session, as if at its prompt.
in_window() { tmux send-keys -t "=$SESSION:$1" "$2" C-m; }

show_window() {
  { tmux capture-pane -p -S -200 -t "=$SESSION:$1" 2>/dev/null || true; } | { grep -v '^$' || true; } | tail -"${2:-20}"
}

save_state() {
  mkdir -p "$RUN_DIR"
  printf 'PORT=%s\nMODE=%s\nTUNNEL=%s\n' "$PORT" "$MODE" "$TUNNEL" > "$STATE"
}

# Read one value saved by the last start (so "status" knows the port that was used).
saved() { [ -f "$STATE" ] && sed -n "s/^$1=//p" "$STATE" | head -1; }

load_state() {
  PORT="${PORT_ARG:-$(saved PORT || true)}"
  PORT="${PORT:-4173}"
  MODE="$(saved MODE || true)"; MODE="${MODE:-preview}"
  TUNNEL="$(saved TUNNEL || true)"; TUNNEL="${TUNNEL:-0}"
}

# ---------------------------------------------------------------- commands

cmd_stop() {
  need tmux "Install it with: brew install tmux"
  # Local on purpose: "restart" must not overwrite the options given on the command line.
  local port
  port="${PORT_ARG:-$(saved PORT || true)}"
  if has_session; then
    tmux kill-session -t "=$SESSION"
    wait_for 10 port_free "${port:-4173}" || true
    info "Stopped (tmux session \"$SESSION\")."
  else
    info "Nothing to stop: no tmux session \"$SESSION\"."
  fi
  rm -f "$TUNNEL_LOG"
}

cmd_status() {
  need tmux "Install it with: brew install tmux"
  load_state
  if ! has_session; then
    echo "Not running (no tmux session \"$SESSION\"). Start it with: ./run.sh"
    return 1
  fi
  echo "tmux session:   $SESSION   (./run.sh attach)"
  if app_up; then
    printf '%-15s %s\n' "App ($MODE):" "http://localhost:$PORT"
  else
    printf '%-15s %s\n' "App ($MODE):" "NOT responding on port $PORT   (./run.sh logs)"
  fi
  if [ "$TUNNEL" = 1 ]; then
    if url="$(tunnel_url)"; then
      echo "Public:         $url"
    else
      echo "Public:         tunnel has no address yet   (./run.sh logs)"
    fi
  else
    echo "Public:         tunnel is off"
  fi
}

cmd_url() {
  load_state
  tunnel_url || die "No tunnel address. Is it running? Try: ./run.sh status"
}

cmd_logs() {
  need tmux "Install it with: brew install tmux"
  has_session || die "Not running (no tmux session \"$SESSION\")."
  echo "----- app -----";    show_window app 25
  echo "----- tunnel -----"; show_window tunnel 25
}

cmd_attach() {
  need tmux "Install it with: brew install tmux"
  has_session || die "Not running (no tmux session \"$SESSION\"). Start it with: ./run.sh"
  if [ -n "${TMUX:-}" ]; then
    tmux switch-client -t "=$SESSION"
  else
    tmux attach-session -t "=$SESSION"
  fi
}

cmd_up() {
  need tmux "Install it with: brew install tmux"
  need node "Install Node.js first."
  need npm  "Install Node.js first."
  need curl "curl is needed to check that the server answers."

  if [ "$MODE" = dev ]; then PORT="${PORT_ARG:-5180}"; else PORT="${PORT_ARG:-4173}"; fi
  if [ "$TUNNEL" = auto ]; then
    if [ "$MODE" = dev ]; then TUNNEL=0; else TUNNEL=1; fi
  fi
  [ "$TUNNEL" = 1 ] && need cloudflared "Install it with: brew install cloudflared   (or run with --no-tunnel)"

  if has_session; then
    warn "Already running. Use ./run.sh restart to start again."
    cmd_status
    return 0
  fi

  owner="$(port_owner "$PORT")"
  [ -z "$owner" ] || die "Port $PORT is already used by $owner. Stop it, or pick another: ./run.sh --port 4180"

  cd "$ROOT"
  mkdir -p "$RUN_DIR"
  : > "$TUNNEL_LOG"

  if [ ! -d node_modules ]; then
    info "Installing dependencies (npm ci)…"
    npm ci
  fi

  if [ "$MODE" = preview ]; then
    if [ "$BUILD" = 1 ]; then
      info "Building the production app…"
      npm run build
    fi
    [ -f dist/index.html ] || die "dist/ is missing. Run without --no-build."
    app_cmd="npx vite preview --port $PORT --strictPort"
  else
    app_cmd="npx vite --port $PORT --strictPort"
  fi

  # --- tmux: one session, three windows -------------------------------------------
  info "Starting tmux session \"$SESSION\"…"
  tmux new-session -d -s "$SESSION" -n app -c "$ROOT"
  save_state
  in_window app "$app_cmd"

  if ! wait_for 45 app_up; then
    show_window app 20 >&2 || true
    die "The app did not answer on http://localhost:$PORT. The session is left open: ./run.sh attach"
  fi

  if [ "$TUNNEL" = 1 ]; then
    info "Opening the tunnel…"
    # --http-host-header localhost: Vite refuses requests whose Host header is not one it
    # knows, so the tunnel presents itself to the local server as "localhost".
    tunnel_cmd="cloudflared tunnel --no-autoupdate --url http://localhost:$PORT --http-host-header localhost"
    [ -n "${TUNNEL_NAME:-}" ] && tunnel_cmd="$tunnel_cmd run $(printf '%q' "$TUNNEL_NAME")"
    tmux new-window -d -t "=$SESSION:" -n tunnel -c "$ROOT"
    in_window tunnel "$tunnel_cmd 2>&1 | tee .cache/run/tunnel.log"
    if ! wait_for 45 tunnel_url; then
      show_window tunnel 20 >&2 || true
      die "The tunnel gave no address. The app is still running locally: ./run.sh status"
    fi
    wait_for 20 tunnel_connected || warn "The tunnel has an address but has not confirmed its connection yet; give it a few seconds."
  fi

  tmux new-window -d -t "=$SESSION:" -n shell -c "$ROOT"

  # --- summary ---------------------------------------------------------------------
  echo
  echo "EChineseZ is running   (tmux session: $SESSION)"
  echo "  On this computer:  http://localhost:$PORT"
  if [ "$TUNNEL" = 1 ]; then
    url="$(tunnel_url)"
    echo "  On your phone:     $url"
    if command -v qrencode >/dev/null 2>&1; then
      echo
      qrencode -t ANSIUTF8 "$url"
    fi
    if [ -z "${TUNNEL_NAME:-}" ]; then
      echo
      warn "This address is new on every start, and anyone who has it can open the app."
      warn "Learning progress is stored in the browser per address: export a backup in"
      warn "Settings before stopping, or use a named tunnel (TUNNEL_NAME) for a stable address."
    fi
  fi
  echo
  echo "  ./run.sh attach    look inside (detach with Ctrl-b d)"
  echo "  ./run.sh status    addresses and health"
  echo "  ./run.sh stop      stop everything"

  if [ "$ATTACH" = 1 ]; then cmd_attach; fi
}

# ---------------------------------------------------------------- arguments

COMMAND=up
while [ $# -gt 0 ]; do
  case "$1" in
    up|start)            COMMAND=up ;;
    stop|down)           COMMAND=stop ;;
    restart)             COMMAND=restart ;;
    status)              COMMAND=status ;;
    url)                 COMMAND=url ;;
    logs)                COMMAND=logs ;;
    attach)              COMMAND=attach ;;
    --dev)               MODE=dev ;;
    --tunnel)            TUNNEL=1 ;;
    --no-tunnel)         TUNNEL=0 ;;
    --no-build)          BUILD=0 ;;
    --attach|-a)         ATTACH=1 ;;
    --port)              [ $# -ge 2 ] || die "--port needs a number"; PORT_ARG="$2"; shift ;;
    --port=*)            PORT_ARG="${1#--port=}" ;;
    -h|--help|help)      usage; exit 0 ;;
    *)                   usage >&2; die "Unknown argument: $1" ;;
  esac
  shift
done

case "$PORT_ARG" in
  ''|*[!0-9]*) [ -z "$PORT_ARG" ] || die "The port must be a number, got: $PORT_ARG" ;;
esac

case "$COMMAND" in
  up)      cmd_up ;;
  stop)    cmd_stop ;;
  restart) cmd_stop; cmd_up ;;
  status)  cmd_status ;;
  url)     cmd_url ;;
  logs)    cmd_logs ;;
  attach)  cmd_attach ;;
esac
