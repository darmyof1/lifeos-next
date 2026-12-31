"""Runs as the first program inside the box: gives the build a way to the one allowed host, then starts the command.
The box has no network. A local port is passed through a socket file to the proxy outside, which allows only api.anthropic.com."""
import os, socket, subprocess, sys, threading

def pump(a, b):
    try:
        while d := a.recv(65536): b.sendall(d)
    except OSError: pass
    try: b.shutdown(socket.SHUT_WR)
    except OSError: pass

def serve(srv):
    while True:
        c, _ = srv.accept()
        try:
            u = socket.socket(socket.AF_UNIX); u.connect("/run/build/proxy.sock")
        except OSError: c.close(); continue
        for x, y in ((c, u), (u, c)): threading.Thread(target=pump, args=(x, y), daemon=True).start()

s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("127.0.0.1", 3128)); s.listen(64)
threading.Thread(target=serve, args=(s,), daemon=True).start()
r = subprocess.run(sys.argv[1:]).returncode
os._exit(r if r >= 0 else 128 - r)
