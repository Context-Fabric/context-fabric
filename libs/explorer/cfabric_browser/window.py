"""The browser in a window of its own (pywebview), instead of a web browser."""

from __future__ import annotations

import socket
import sys
import threading
import time
import webbrowser
from pathlib import Path
from typing import Any

from cfabric_browser import __version__

# Web storage of the window (settings, search history, saved workspaces). It is
# tied to the address, so the window uses a fixed port where it can.
STORAGE = Path.home() / ".cfabric" / "window"

# How long the interface may take to start before the window loads it again,
# and how often it does so.
PATIENCE = 20.0
RELOADS = 2


def _taken(host: str, port: int) -> bool:
    """Whether something listens on a port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if sys.platform != "win32":
            # connections of a window closed a moment ago linger on the port
            # (TIME_WAIT); without this, the next start moved to another port,
            # where the web storage (settings, workspaces) is another one. On
            # Windows they don't, and there it would allow taking a used port.
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s.bind((host, port))
        except OSError:
            return True
    if sys.platform != "darwin":
        return False
    # macOS lets us bind 127.0.0.1 beside a program that listens on all addresses.
    # (Not asked elsewhere: under WSL, connecting succeeds on any port.)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        local = "127.0.0.1" if host == "0.0.0.0" else host
        return s.connect_ex((local, port)) == 0


def free_port(host: str, start: int, tries: int = 20) -> int:
    """The first port from `start` on which nothing listens yet."""
    for port in range(start, start + tries):
        if not _taken(host, port):
            return port
    raise OSError(f"No free port in {start}-{start + tries - 1}")


def watch(window: Any, started: threading.Event, url: str) -> bool:
    """Wait until the interface runs in the window; load it again if it doesn't.

    Whatever kept the page from starting, the user then doesn't have to close
    and reopen a blank window. Returns whether the interface started.
    """
    for attempt in range(RELOADS + 1):
        if attempt:
            print(f"Loading the interface again ({attempt})", flush=True)
            window.load_url(url)
        begin = time.monotonic()
        while time.monotonic() - begin < PATIENCE:
            if started.wait(0.25):
                took = time.monotonic() - begin
                print(f"The interface started after {took:.1f} s", flush=True)
                return True
            if window.events.closed.is_set():
                return False
        print(f"The interface did not start within {PATIENCE:.0f} s", flush=True)
    return False


def _close(window: Any) -> None:
    """Close the window from another thread, as its close button does."""
    window.events.loaded.wait(10)
    if sys.platform == "win32":
        # pywebview's destroy() waits for an answer of the window's thread, which
        # may have ended by then; that crashes the program
        from System import Action

        window.native.BeginInvoke(Action(window.native.Close))
    else:
        window.destroy()


def run_window(app: Any, host: str, port: int, url: str, check: bool = False) -> int:
    """Serve `app` in a background thread and show it in a window until closed.

    With `check` (the packaging tests), close the window as soon as the
    interface runs in it; the result is 1 if it doesn't start.
    """
    try:
        import webview
    except ImportError:
        print(
            "cfabric-browser: --window needs pywebview:"
            " pip install cfabric-browser[window]",
            file=sys.stderr,
        )
        return 2
    import uvicorn

    config = uvicorn.Config(
        app,
        host=host,
        port=port,
        log_level="warning",
        # the page's open connections (events) end with the window: don't keep the
        # program running unseen for them
        timeout_graceful_shutdown=1,
        # without a console (the standalone program) there is nowhere to log to
        log_config=None if sys.stdout is None else uvicorn.config.LOGGING_CONFIG,
    )
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, name="cfabric-server", daemon=True)
    thread.start()
    while not server.started:
        if not thread.is_alive():
            return 1
        time.sleep(0.05)

    webview.settings["ALLOW_DOWNLOADS"] = True  # TSV export, saved workspaces
    # an address per version, so that a page the web view kept from an earlier one
    # is not used; the interface takes it off again (main.tsx)
    first = f"{url}?_v={__version__}"
    window = webview.create_window(
        "CACCHT Explorer", first, width=1400, height=900, min_size=(640, 480)
    )
    STORAGE.mkdir(parents=True, exist_ok=True)
    outcome = {"started": False}

    def on_start() -> None:
        outcome["started"] = watch(window, app.state.page_started, first)
        if check:
            _close(window)

    try:
        webview.start(on_start, private_mode=False, storage_path=str(STORAGE))
    except Exception as e:  # noqa: BLE001
        if check:
            print(f"No window possible: {e}", flush=True)
            return 1
        # no window toolkit (on Linux pywebview needs GTK or Qt; on Windows .NET
        # may refuse to load it), or the window failed: use a web browser
        print(f"No window possible ({e}); opening a web browser instead.", flush=True)
        print(f"CACCHT Explorer at {url}  (Ctrl+C to stop)", flush=True)
        webbrowser.open(url)
        try:
            while thread.is_alive():
                thread.join(timeout=0.5)
        except KeyboardInterrupt:
            pass

    # the window is closed: stop the server, which stops the search workers
    server.should_exit = True
    thread.join(timeout=15)
    return 1 if check and not outcome["started"] else 0
