import { test, expect } from "vitest";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";

async function api(
  path: string,
  token = "",
  data?: unknown,
  method = data ? "POST" : "GET",
) {
  const response = await fetch("http://127.0.0.1:4100" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    body: JSON.stringify(data),
  });
  if (!response.ok) throw Error(path + " " + response.status);
  return response.json();
}
async function account() {
  const { token } = await api("/register", "", {
    username: crypto.randomUUID().replaceAll("-", "").slice(0, 20),
    password: crypto.randomUUID(),
  });
  return token as string;
}
test("협업 서버: 미초대·회수된 연결 거절, 열람자 쓰기 차단과 구독 유지", async () => {
  const [owner, guest] = await Promise.all([account(), account()]);
  const { spaces } = await api("/me", owner);
  const { id } = await api("/workspaces/" + spaces[0].id + "/boards", owner, {
    name: "권한 검사",
  });
  const path = "/boards/" + id + "/invites";
  const providers: HocuspocusProvider[] = [];
  function connect(token: string) {
    const document = new Y.Doc();
    const status = { value: "pending" };
    const provider = new HocuspocusProvider({
      url: "ws://127.0.0.1:4101",
      name: id,
      document,
      token,
      onSynced: ({ state }) => {
        if (state) status.value = "synced";
      },
      onAuthenticationFailed: () => {
        status.value = "denied";
      },
      onStateless: ({ payload }) => {
        status.value = payload;
      },
    });
    providers.push(provider);
    return { status, objects: document.getMap("objects"), provider };
  }
  try {
    const denied = connect(guest);
    await expect.poll(() => denied.status.value).toBe("denied");
    denied.provider.destroy();
    const link = await api(path, owner, { role: "VIEWER", minutes: 1 });
    await api("/accept", guest, { token: link.token });
    const a = connect(owner),
      v = connect(guest);
    await expect
      .poll(() => [a.status.value, v.status.value])
      .toEqual(["synced", "synced"]);
    expect(v.provider.authorizedScope).toBe("readonly");
    v.objects.set("viewer", new Y.Map([["x", 100]]));
    a.objects.set("owner", new Y.Map([["x", 7]]));
    await expect.poll(() => v.objects.size).toBe(2);
    const fresh = connect(owner);
    await expect.poll(() => fresh.status.value).toBe("synced");
    expect(fresh.objects.toJSON()).toEqual({ owner: { x: 7 } });
    expect(a.objects.toJSON()).toEqual(fresh.objects.toJSON());
    await api(path + "/" + link.id, owner, undefined, "DELETE");
    await expect.poll(() => v.status.value).toBe("access-changed");
    const retry = connect(guest);
    await expect.poll(() => retry.status.value).toBe("denied");
    await api("/logout", owner, {});
    await expect.poll(() => a.status.value).toBe("access-changed");
  } finally {
    for (const p of providers) {
      p.destroy();
      p.document.destroy();
    }
  }
}, 20000);

test("1분 초대가 만료되면 유휴 열람자도 연결 종료, 수락과 재접속 거절", async () => {
  const [owner, guest] = await Promise.all([account(), account()]);
  const { spaces } = await api("/me", owner);
  const { id } = await api("/workspaces/" + spaces[0].id + "/boards", owner, {
    name: "만료 검사",
  });
  const link = await api("/boards/" + id + "/invites", owner, {
    role: "VIEWER",
    minutes: 1,
  });
  await api("/accept", guest, { token: link.token });
  const events: string[] = [];
  const provider = new HocuspocusProvider({
    url: "ws://127.0.0.1:4101",
    name: id,
    token: guest,
    onSynced: ({ state }) => {
      if (state) events.push("synced");
    },
    onStateless: ({ payload }) => events.push(payload),
  });
  try {
    await expect.poll(() => events).toContain("synced");
    await expect
      .poll(() => events, { timeout: 66000, interval: 500 })
      .toContain("access-changed");
    await expect(api("/accept", guest, { token: link.token })).rejects.toThrow(
      "404",
    );
    await expect(api("/boards/" + id, guest)).rejects.toThrow("404");
  } finally {
    provider.destroy();
    provider.document.destroy();
  }
}, 75000);
