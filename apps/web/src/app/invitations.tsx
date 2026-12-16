import { useState, useEffect } from "react";
import {
  Check,
  Copy,
  Globe,
  Link2,
  LockKeyhole,
  UserPlus,
  X,
} from "lucide-react";
import { request, message } from "./api";
import "./sharing.css";

type Role = "EDITOR" | "VIEWER";
type Settings = {
  enabled: boolean;
  publicAccess: boolean;
  role: Role;
  token: string | null;
  viewerOnly: boolean;
  legacy: number;
  recipients: { username: string; role: Role | null }[];
};
const labels = { VIEWER: "읽기 전용", EDITOR: "편집 가능" };

export function Invitations({ id, owner }: { id: string; owner: boolean }) {
  const [settings, setSettings] = useState<Settings>();
  const [rotating, setRotating] = useState(false);
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false),
    [copied, setCopied] = useState(false),
    [error, setError] = useState("");
  const path = "/boards/" + id + "/sharing";
  useEffect(() => {
    let live = true;
    if (owner)
      request<Settings>(path)
        .then((result) => {
          if (live) setSettings(result);
        })
        .catch((e) => {
          if (live) setError(message(e));
        });
    return () => {
      live = false;
    };
  }, [owner, path]);
  async function change(data: Record<string, unknown>) {
    if (busy) return;
    setError("");
    setBusy(true);
    setCopied(false);
    setRotating(false);
    try {
      const updated = await request<Settings>(path, "PATCH", data);
      setSettings(updated);
      if (data.type === "invite") setUsername("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!owner)
    return (
      <p>공유 링크는 워크스페이스 소유자와 관리자만 설정할 수 있습니다.</p>
    );
  if (!settings)
    return error ? (
      <p role="alert">{error}</p>
    ) : (
      <p>공유 설정을 불러오는 중…</p>
    );
  const { enabled, publicAccess, role, recipients, viewerOnly, legacy } =
    settings;
  const url = location.origin + "/?join=1#share=" + settings.token;
  const options = (
    <>
      <option value="VIEWER">읽기 전용</option>
      {!viewerOnly && <option value="EDITOR">편집 가능</option>}
    </>
  );
  return (
    <fieldset className="share-settings" disabled={busy}>
      <div className="row share-toggle">
        <Link2 size={19} />
        <strong>공유 링크</strong>
        <button
          type="button"
          role="switch"
          aria-label="공유 링크 활성화"
          aria-checked={enabled}
          onClick={() => change({ type: "enabled", value: !enabled })}
        >
          <span />
        </button>
      </div>
      {legacy > 0 && (
        <div className="legacy-share">
          이전 초대 링크 {legacy}개가 유효합니다. 새 링크를 켜면 이전 링크는
          회수됩니다.
          <button onClick={() => change({ type: "enabled", value: false })}>
            이전 링크 모두 회수
          </button>
        </div>
      )}
      {!enabled ? (
        <p>
          링크를 켜면 접근할 사람과 권한을 설정할 수 있습니다. 워크스페이스
          멤버의 권한은 그대로 유지됩니다.
        </p>
      ) : (
        <>
          <div className="row share-url">
            <input
              readOnly
              aria-label="공유 링크 주소"
              value={url}
              onFocus={(e) => e.target.select()}
            />
            <button
              className="primary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setError("");
                } catch {
                  setError("링크 주소를 선택해 직접 복사하세요.");
                }
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "복사됨" : "링크 복사"}
            </button>
          </div>
          <div className="renew-link">
            {rotating ? (
              <>
                <p>
                  기존 주소와 해당 주소로만 참여한 사용자의 접근이 종료됩니다.
                  아이디 초대와 멤버 권한은 유지됩니다.
                </p>
                <div className="row">
                  <button onClick={() => setRotating(false)}>취소</button>
                  <button
                    className="primary"
                    onClick={() => change({ type: "rotate" })}
                  >
                    재발급 확정
                  </button>
                </div>
              </>
            ) : (
              <>
                <button onClick={() => setRotating(true)}>링크 재발급</button>
                <small>링크를 끄거나 재발급하면 이전 주소는 폐기됩니다.</small>
              </>
            )}
          </div>
          <label>접근 가능 사용자</label>
          <div className="share-scope">
            <button
              aria-pressed={publicAccess}
              onClick={() =>
                !publicAccess && change({ type: "public", value: true })
              }
            >
              <Globe size={16} />
              모든 사람
            </button>
            <button
              aria-pressed={!publicAccess}
              onClick={() =>
                publicAccess && change({ type: "public", value: false })
              }
            >
              <LockKeyhole size={16} />
              초대받은 사용자
            </button>
          </div>
          <p>
            {publicAccess
              ? "링크가 있는 누구나 로그인 없이 보드를 열 수 있습니다."
              : "초대 목록의 아이디로 로그인해야 열 수 있습니다."}
          </p>
          <label className="row">
            기본 접근 권한
            <select
              aria-label="기본 접근 권한"
              value={role}
              disabled={viewerOnly}
              onChange={(e) => change({ type: "role", role: e.target.value })}
            >
              {options}
            </select>
          </label>
          {viewerOnly ? (
            <p>Starter에서는 읽기 전용으로만 공유할 수 있습니다.</p>
          ) : publicAccess && role === "EDITOR" ? (
            <p className="share-warning">
              로그인하지 않은 사람도 링크로 보드를 수정할 수 있습니다.
            </p>
          ) : null}
          {!publicAccess && (
            <section>
              <strong>초대받은 사용자 · {recipients.length}명</strong>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void change({ type: "invite", username: username.trim() });
                }}
              >
                <input
                  aria-label="초대할 아이디"
                  placeholder="사용자 아이디 입력"
                  value={username}
                  maxLength={254}
                  required
                  autoComplete="off"
                  onChange={(e) => setUsername(e.target.value)}
                />
                <button className="primary" disabled={!username.trim()}>
                  <UserPlus size={16} />
                  초대
                </button>
              </form>
              <p>초대하면 상대방의 ‘공유받은 보드’에 표시됩니다.</p>
              {recipients.map((r) => (
                <div className="row share-member" key={r.username}>
                  <b>{r.username}</b>
                  <select
                    aria-label={r.username + " 접근 권한"}
                    disabled={viewerOnly}
                    value={r.role ?? ""}
                    onChange={(e) =>
                      change({
                        type: "permission",
                        username: r.username,
                        role: e.target.value || null,
                      })
                    }
                  >
                    <option value="">기본 · {labels[role]}</option>
                    {options}
                  </select>
                  <button
                    title="초대 취소"
                    aria-label={r.username + " 초대 취소"}
                    onClick={() =>
                      change({ type: "remove", username: r.username })
                    }
                  >
                    <X size={16} />
                  </button>
                </div>
              ))}
            </section>
          )}
          <p>
            설정은 즉시 적용됩니다. 링크를 끄면 공유 접근이 중단되며 초대 목록은
            유지됩니다.
          </p>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
}
