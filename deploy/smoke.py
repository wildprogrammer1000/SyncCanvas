"""Public HTTPS and WebSocket handshake, without creating data or logging links."""
import base64
import hashlib
import http.client
import json
import os

host = "synccanvas.seungjuh.com"


def request(path, headers=None):
    client = http.client.HTTPSConnection(host, timeout=10)
    client.request("GET", path, headers=headers or {})
    return client, client.getresponse()


def check(path):
    client, response = request(path)
    try:
        if response.status != 200:
            raise RuntimeError(f"{path}: HTTP {response.status}")
        return json.load(response)
    finally:
        client.close()


def websocket(origin, expected):
    key = base64.b64encode(os.urandom(16)).decode()
    client, response = request("/ws", {
        "Origin": origin, "Upgrade": "websocket", "Connection": "Upgrade",
        "Sec-WebSocket-Key": key, "Sec-WebSocket-Version": "13",
    })
    try:
        if response.status != expected:
            raise RuntimeError(f"/ws: HTTP {response.status}, expected {expected}")
        if expected == 101:
            challenge = (key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").encode()
            accept = base64.b64encode(hashlib.sha1(challenge).digest()).decode()
            if response.getheader("Sec-WebSocket-Accept") != accept:
                raise RuntimeError("Invalid WebSocket handshake")
    finally:
        client.close()


if __name__ == "__main__":
    if check("/api/health") != {"database": "ok", "redis": "PONG"}:
        raise RuntimeError("Database or Redis not ready")
    websocket("https://" + host, 101)
    websocket("https://example.invalid", 403)
    print("HTTPS, database, Redis, WSS and origin checks passed")
    if not {"connections", "reconnects", "saves", "failures", "saveP95Ms"} <= check("/api/health/metrics").keys():
        raise RuntimeError("Incomplete metrics")
