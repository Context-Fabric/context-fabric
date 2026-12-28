"""The program's window: its port, a page that doesn't start, pages kept too long."""

import socket
import sys
import threading

import pytest
from cfabric_browser import window
from cfabric_browser.app import create_app
from cfabric_browser.corpora import CorpusService
from cfabric_browser.workers import SearchPool
from fastapi.testclient import TestClient


def listen() -> socket.socket:
    """On a port as the program uses, not one the system hands out: on Windows
    whole ranges around those can be reserved."""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    if sys.platform != "win32":
        # as asyncio does for the program's server; Linux asks it of both
        s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("127.0.0.1", window.free_port("127.0.0.1", 8507)))
    s.listen()
    return s


def test_a_port_in_use_is_left_alone():
    with listen() as s:
        port = s.getsockname()[1]
        assert window.free_port("127.0.0.1", port) > port


def test_a_port_closed_a_moment_ago_is_used_again():
    # the server closes first, so its side of the connection stays (TIME_WAIT)
    with listen() as s:
        port = s.getsockname()[1]
        with socket.create_connection(("127.0.0.1", port)) as c:
            (served, _) = s.accept()
            served.close()
            assert c.recv(1) == b""
    assert window.free_port("127.0.0.1", port) == port


class Window:
    """Stands in for pywebview's window."""

    def __init__(self, on_load=None):
        self.loaded = []
        self.on_load = on_load
        self.events = type("Events", (), {"closed": threading.Event()})()

    def load_url(self, url):
        self.loaded.append(url)
        if self.on_load:
            self.on_load()


@pytest.fixture(autouse=True)
def impatient(monkeypatch):
    monkeypatch.setattr(window, "PATIENCE", 0.3)


def test_watch():
    started = threading.Event()
    started.set()
    w = Window()
    assert window.watch(w, started, "u") and w.loaded == []

    # blank at first, there after loading again
    started = threading.Event()
    w = Window(on_load=started.set)
    assert window.watch(w, started, "u") and w.loaded == ["u"]

    w = Window()
    assert not window.watch(w, threading.Event(), "u")
    assert len(w.loaded) == window.RELOADS

    w = Window()
    w.events.closed.set()
    assert not window.watch(w, threading.Event(), "u") and w.loaded == []


def test_pages_are_not_kept_and_say_they_started(tmp_path, capsys):
    (tmp_path / "index.html").write_text("<div id=root></div>")
    (tmp_path / "guide").mkdir()
    (tmp_path / "guide" / "index.html").write_text("guide")
    app = create_app(
        CorpusService([]), SearchPool([]), static_dir=tmp_path, manage_pool=False
    )
    c = TestClient(app)
    for path in ("/", "/index.html", "/Genesis/1", "/?_v=0.1.6", "/guide/"):
        assert c.get(path).headers["cache-control"] == "no-store", path

    c.post("/api/page", json={"state": "error", "message": "Not loaded: x.js"})
    assert "Not loaded: x.js" in capsys.readouterr().err
    assert not app.state.page_started.is_set()
    c.post("/api/page", json={"state": "started"})
    assert app.state.page_started.is_set()
