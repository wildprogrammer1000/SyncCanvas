import { useState, useEffect } from "react";
import { request, roles, message } from "./api";
type Link = {
  id: string;
  role: "EDITOR" | "VIEWER";
  expiresAt: string;
  revokedAt: string | null;
  _count: { grants: number };
};
export function Invitations({
  id,
  owner,
  viewerOnly,
}: {
  id: string;
  owner: boolean;
  viewerOnly?: boolean;
}) {
  const [links, setLinks] = useState<Link[]>([]),
    [issued, setIssued] = useState<{ id: string; token: string } | null>(null);
  const [error, setError] = useState(""),
    [copied, copy] = useState(false),
    [busy, setBusy] = useState(false);
  const path = "/boards/" + id + "/invites";
  useEffect(() => {
    if (owner)
      request<Link[]>(path)
        .then(setLinks)
        .catch((e) => setError(message(e)));
  }, [owner, path]);
  async function change(link?: string, form?: FormData) {
    setBusy(true);
    setError("");
    try {
      if (link) {
        await request(path + "/" + link, "DELETE");
        if (issued?.id === link) setIssued(null);
      } else if (form) {
        setIssued(
          await request<{ id: string; token: string }>(path, "POST", {
            role: form.get("role"),
            minutes: Number(form.get("minutes")),
          }),
        );
        copy(false);
      }
      setLinks(await request<Link[]>(path));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!owner)
    return <p>소유자와 관리자만 초대 링크를 발급하거나 회수할 수 있습니다.</p>;
  const url = issued ? location.origin + "/?join=1#invite=" + issued.token : "";
  return (
    <div className="invites">
      <p>
        {viewerOnly
          ? "Starter는 나만 편집할 수 있으며 공유 링크는 열람 전용입니다."
          : "링크를 받은 계정은 만료 또는 회수 전까지 참여할 수 있습니다."}
      </p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void change(undefined, new FormData(e.currentTarget));
        }}
      >
        <select name="role" aria-label="초대 권한">
          <option value="VIEWER">열람자</option>
          {!viewerOnly && <option value="EDITOR">편집자</option>}
        </select>
        <select name="minutes" aria-label="유효 기간" defaultValue="1440">
          <option value="1">1분</option>
          <option value="60">1시간</option>
          <option value="1440">1일</option>
          <option value="10080">7일</option>
        </select>
        <button className="primary" disabled={busy}>
          링크 발급
        </button>
      </form>
      {issued && (
        <>
          <p>지금 복사하세요. 창을 닫으면 다시 볼 수 없습니다.</p>
          <input
            readOnly
            aria-label="초대 링크"
            value={url}
            onFocus={(e) => e.target.select()}
          />
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(url)
                .then(() => copy(true))
                .catch(() => setError("링크를 직접 복사하세요."))
            }
          >
            {copied ? "복사됨" : "링크 복사"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {links.map((l) => (
        <div className="linkrow" key={l.id}>
          <div>
            <b>
              {roles[l.role]} · {l._count.grants}명{" "}
              {issued?.id === l.id ? "· 방금 발급" : ""}
            </b>
            <p>{new Date(l.expiresAt).toLocaleString("ko-KR")} 만료</p>
          </div>
          {l.revokedAt ? (
            "회수됨"
          ) : Date.parse(l.expiresAt) <= Date.now() ? (
            "만료됨"
          ) : (
            <button disabled={busy} onClick={() => change(l.id)}>
              회수
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
