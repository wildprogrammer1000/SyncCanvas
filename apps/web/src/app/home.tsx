"use client";
import { useEffect, useState, useCallback } from "react";
import { Brand, Diagram, Editor, Demo } from "./editor";
import {
  type Account,
  type OpenBoard,
  request,
  message,
  roles,
  sessionKey,
} from "./api";
import { cachedBoard } from "./offline";
import { Dashboard } from "./dashboard";

export default function Home({
  entry,
}: {
  entry?: "login" | "register" | "dashboard";
}) {
  const [screen, setScreen] = useState<
    "loading" | "demo" | "login" | "list" | "invite" | "board" | "denied"
  >("loading");
  const [me, setMe] = useState<Account>(),
    [board, setBoard] = useState<OpenBoard>(),
    [error, setError] = useState("");
  const [guestToken, setGuestToken] = useState<string>();
  const [register, setRegister] = useState(entry === "register"),
    [busy, setBusy] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const [username, setUsername] = useState(""),
    [checked, setChecked] = useState(""),
    [checking, setChecking] = useState(false);
  async function check() {
    setError("");
    setChecked("");
    if (!/^[a-zA-Z0-9가-힣_]{3,24}$/.test(username.trim())) {
      setError("아이디는 한글, 영문, 숫자, 밑줄로 3~24자 입력하세요.");
      return;
    }
    setChecking(true);
    try {
      const { available } = await request<{ available: boolean }>(
        "/username/check",
        "POST",
        { username },
      );
      if (available) setChecked(username);
      else setError("이미 사용 중인 아이디입니다.");
    } catch (e) {
      setError(message(e));
    } finally {
      setChecking(false);
    }
  }
  const [revision, reloadShare] = useState(0);
  const denied = useCallback((changed = false) => {
    void cachedBoard(null);
    if (changed && location.hash.startsWith("#share=")) {
      setScreen("loading");
      reloadShare((value) => value + 1);
      return;
    }
    setScreen("denied");
    setError(
      "접근 권한이 변경되었거나 보드가 복원되었습니다. 미전송 변경은 반영되지 않았습니다.",
    );
  }, []);
  useEffect(() => {
    function changeLink() {
      if (new URLSearchParams(location.search).has("join")) location.reload();
    }
    window.addEventListener("hashchange", changeLink);
    return () => window.removeEventListener("hashchange", changeLink);
  }, []);
  useEffect(() => {
    const query = new URLSearchParams(location.search),
      id = query.get("board");
    if (query.has("demo") || id === "demo" || id?.startsWith("test-")) {
      setScreen("demo");
      return;
    }
    const link =
      query.has("join") && location.hash.startsWith("#share=")
        ? location.hash.slice(7)
        : null;
    const signedIn = !!sessionStorage.getItem(sessionKey);
    if (entry && signedIn && entry !== "dashboard") {
      location.replace("/dashboard");
      return;
    }
    if (!signedIn && entry === "dashboard") {
      location.replace("/login");
      return;
    }
    if (!signedIn && link === null) {
      setScreen("login");
      return;
    }
    let live = true;
    async function load() {
      const local =
        !navigator.onLine && (id || link) ? await cachedBoard() : undefined;
      if (!live) return;
      if (local) {
        setBoard(local);
        setScreen("board");
        return;
      }
      try {
        if (link !== null) {
          const result = await request<OpenBoard | { loginRequired: true }>(
            "/open-share",
            "POST",
            { token: link },
          );
          if (!live) return;
          if ("loginRequired" in result) {
            setScreen("login");
            return;
          }
          if (!signedIn) setGuestToken("share:" + link);
          await cachedBoard(result);
          if (!live) return;
          setBoard(result);
          setScreen("board");
        } else if (id) {
          const result = await request<OpenBoard>(
            "/boards/" + encodeURIComponent(id),
          );
          if (!live) return;
          if (result.archived) throw new Error("보관된 보드입니다.");
          await cachedBoard(result);
          if (!live) return;
          setBoard(result);
          setScreen("board");
        } else {
          const account = await request<Account>("/me");
          if (!live) return;
          setMe(account);
          setScreen(location.hash.startsWith("#invite=") ? "invite" : "list");
        }
      } catch (e) {
        if (live) {
          const saved =
            e instanceof TypeError && (id || link)
              ? await cachedBoard()
              : undefined;
          if (!live) return;
          if (saved) {
            setBoard(saved);
            setScreen("board");
            return;
          }
          if (!(e instanceof TypeError)) void cachedBoard(null);
          setError(message(e));
          setScreen("denied");
        }
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [revision, entry]);
  async function submit(form?: FormData) {
    if (form && register && (!checked || checked !== username)) return;
    if (form && register && form.get("password") !== form.get("confirmation")) {
      setMismatch(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (form) {
        const { token } = await request<{ token: string }>(
          register ? "/register" : "/login",
          "POST",
          { username: form.get("username"), password: form.get("password") },
        );
        sessionStorage.setItem(sessionKey, token);
        const query = new URLSearchParams(location.search);
        if (query.has("checkout")) {
          const params = new URLSearchParams({
            plan: query.get("checkout") || "team",
            cycle: query.get("cycle") === "annual" ? "annual" : "monthly",
          });
          if (query.has("seats")) params.set("seats", query.get("seats")!);
          location.replace("/checkout?" + params);
        } else if (entry) location.replace("/dashboard");
        else location.reload();
      } else {
        const { id } = await request<OpenBoard>("/accept", "POST", {
          token: location.hash.slice(8),
        });
        location.replace("/?board=" + id);
      }
    } catch (e) {
      setError(message(e));
      setChecked("");
      setBusy(false);
    }
  }
  if (screen === "demo") return <Demo />;
  if (screen === "loading")
    return (
      <main className="landing">
        <section className="login">
          <Brand />
          <h1>실시간 협업 화이트보드</h1>
          <p>팀과 함께 아이디어를 그리고 링크로 공유하세요.</p>
          <a href="/pricing">요금제 비교</a>
          <p role="status">불러오는 중…</p>
        </section>
      </main>
    );
  if (screen === "board" && board)
    return (
      <Editor
        generation={board.generation}
        member={!!board.workspaceId}
        name={board.id}
        title={board.name}
        username={board.username}
        role={roles[board.role]}
        token={guestToken ?? sessionStorage.getItem(sessionKey)!}
        denied={denied}
        leave={() => location.assign(guestToken ? "/" : "/dashboard")}
        logout={() => location.assign("/login")}
      />
    );
  if (screen === "list" && me) return <Dashboard account={me} />;
  return (
    <main className="landing">
      <section className="login">
        <div>
          <a href="/" aria-label="SyncCanvas 홈">
            <Brand />
          </a>
          {screen === "login" ? (
            <>
              <h1>{register ? "회원가입" : "로그인"}</h1>
              <p>
                {location.hash.startsWith("#share=")
                  ? "초대받은 아이디로 로그인하면 보드가 열립니다."
                  : location.hash.startsWith("#invite=")
                    ? "초대를 수락하려면 로그인하세요."
                    : "내 보드에서 팀과 함께 작업하세요."}
              </p>
              <form
                className="auth"
                onInput={(e) => {
                  if (!register) return;
                  const data = new FormData(e.currentTarget);
                  const confirmation = data.get("confirmation");
                  setMismatch(
                    !!confirmation && confirmation !== data.get("password"),
                  );
                }}
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(new FormData(e.currentTarget));
                }}
              >
                <label htmlFor="username">아이디</label>
                <div className="row username">
                  <input
                    id="username"
                    name="username"
                    required
                    value={username}
                    readOnly={checking || busy}
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      setChecked("");
                      setError("");
                    }}
                    placeholder={register ? "3~24자" : "아이디"}
                  />
                  {register && (
                    <button
                      type="button"
                      disabled={busy || checking}
                      onClick={check}
                    >
                      {checking ? "확인 중" : "중복 확인"}
                    </button>
                  )}
                </div>
                {register && (
                  <p role="status">
                    {checked
                      ? "사용 가능한 아이디입니다."
                      : "한글, 영문, 숫자, 밑줄 · 영문 대소문자 구분 없음"}
                  </p>
                )}
                <label>
                  비밀번호
                  <input
                    type="password"
                    name="password"
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete={
                      register ? "new-password" : "current-password"
                    }
                    placeholder="8자 이상"
                  />
                </label>
                {register && (
                  <>
                    <label>
                      비밀번호 확인
                      <input
                        type="password"
                        name="confirmation"
                        required
                        maxLength={128}
                        autoComplete="new-password"
                        placeholder="비밀번호를 다시 입력하세요"
                        aria-invalid={mismatch}
                        aria-describedby={
                          mismatch ? "password-error" : undefined
                        }
                      />
                    </label>
                    {mismatch && (
                      <p id="password-error" role="alert">
                        비밀번호가 일치하지 않습니다.
                      </p>
                    )}
                  </>
                )}
                <button
                  disabled={busy || (register && (!checked || mismatch))}
                  className="primary"
                >
                  {register ? "계정 만들기" : "로그인"}
                </button>
              </form>
              <div className="row">
                {entry ? (
                  <a href={register ? "/login" : "/register"}>
                    {register ? "로그인으로" : "회원가입"}
                  </a>
                ) : (
                  <button
                    disabled={busy || checking}
                    onClick={() => {
                      setRegister(!register);
                      setMismatch(false);
                      setChecked("");
                      setError("");
                    }}
                  >
                    {register ? "로그인으로" : "회원가입"}
                  </button>
                )}
                <a href="/pricing">요금제</a>
                <a href="/?demo=1">데모 체험</a>
                <a href="/docs">기술 문서</a>
              </div>
            </>
          ) : screen === "invite" ? (
            <>
              <h1>보드 초대</h1>
              <p>{me?.username} 계정으로 참여합니다.</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => submit()}
              >
                초대 수락
              </button>
              <a href="/">목록으로 돌아가기</a>
            </>
          ) : (
            <>
              <h1>보드를 열 수 없습니다</h1>
              <button onClick={() => location.reload()}>다시 열기</button>
              <a href="/">보드 목록으로</a>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </div>
        <div className="art dots">
          <Diagram />
        </div>
      </section>
    </main>
  );
}
