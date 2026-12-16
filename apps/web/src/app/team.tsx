import { Modal } from "./modal";
import { useState } from "react";
import { X, Search, Users, Mail } from "lucide-react";
import {
  roles,
  request,
  message,
  type Account,
  type Space,
  type TeamRole,
} from "./api";

type Lookup = {
  username: string | null;
  status: "available" | "pending" | "missing" | "member";
};
export function TeamDialog({
  space,
  me,
  inbox,
  close,
  refresh,
}: {
  space: Space;
  me: Account;
  inbox: boolean;
  close: () => void;
  refresh: (id?: string) => Promise<void>;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState(""),
    [found, setFound] = useState<Lookup>(),
    [role, setRole] = useState<TeamRole>("VIEWER");
  const path = "/workspaces/" + space.id;
  const owner = space.role === "OWNER",
    manage = owner || space.role === "ADMIN",
    full = space.used + space.reserved >= space.seats;
  const allowed = (role: TeamRole) =>
    role !== "OWNER" && (owner || (manage && role !== "ADMIN"));
  function options(current: TeamRole) {
    return (["VIEWER", "EDITOR", "ADMIN"] as const)
      .filter((r) => allowed(r) && (space.plan !== "starter" || r === "VIEWER"))
      .map((r) => (
        <option
          key={r}
          value={r}
          disabled={full && current === "VIEWER" && r !== "VIEWER"}
        >
          {roles[r]}
        </option>
      ));
  }
  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function mutate(url: string, method: string, data?: unknown, open?: string) {
    void run(async () => {
      await request(url, method, data);
      setQuery("");
      setFound(undefined);
      await refresh(open);
      if (open !== undefined) close();
    });
  }
  return (
    <Modal
      className="team"
      label={inbox ? "받은 초대" : "멤버 관리"}
      onDismiss={close}
    >
      <h2>
        {inbox ? (
          <>
            <Mail size={20} />
            받은 초대
          </>
        ) : (
          <>
            <Users size={20} />
            멤버 관리
          </>
        )}
        <button className="right" aria-label="닫기" onClick={close}>
          <X size={18} />
        </button>
      </h2>
      {error && <p role="alert">{error}</p>}
      {inbox ? (
        <>
          {!me.inbox.length && <p>받은 워크스페이스 초대가 없습니다.</p>}
          {me.inbox.map((inv) => {
            const respond = (accept: boolean) =>
              mutate(
                "/workspaces/" +
                  inv.workspace.id +
                  "/invitations/" +
                  inv.id +
                  "/respond",
                "POST",
                { accept },
                accept ? inv.workspace.id : undefined,
              );
            return (
              <div key={inv.id} className="team-row">
                <div>
                  <b>{inv.workspace.name}</b>
                  <p>
                    {inv.sender.username}님의 초대 · {roles[inv.role]}
                  </p>
                </div>
                <button disabled={busy} onClick={() => respond(false)}>
                  거절
                </button>
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => respond(true)}
                >
                  수락
                </button>
              </div>
            );
          })}
        </>
      ) : (
        <>
          <div className="seat-info">
            <div className="row">
              <b>{space.name}</b>
              <strong>
                시트 {space.used} / {space.seats} 사용
              </strong>
            </div>
            <div className="seat-meter">
              {[
                space.used,
                space.reserved,
                space.seats - space.used - space.reserved,
              ].map(
                (n, i) =>
                  n > 0 && (
                    <i
                      key={i}
                      style={{ flex: n }}
                      className={["used", "reserved", ""][i]}
                    />
                  ),
              )}
            </div>
            <p>
              초대 예약 {space.reserved}석 · 남은 시트{" "}
              {space.seats - space.used - space.reserved}석
            </p>
            <p>열람자와 개별 보드 게스트는 시트를 사용하지 않습니다.</p>
          </div>
          {manage && (
            <>
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    setFound(
                      await request<Lookup>(
                        path +
                          "/lookup?username=" +
                          encodeURIComponent(query.trim()),
                      ),
                    );
                  });
                }}
              >
                <input
                  aria-label="사용자 아이디"
                  placeholder="초대할 사용자 아이디"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setFound(undefined);
                    setError("");
                  }}
                  readOnly={busy}
                />
                <button disabled={busy || !query.trim()}>
                  <Search size={16} />
                  검색
                </button>
              </form>
              {found &&
                (found.status === "available" ? (
                  <div className="team-row">
                    <b>{found.username}</b>
                    <select
                      aria-label="초대 역할"
                      value={role}
                      onChange={(e) => setRole(e.target.value as TeamRole)}
                    >
                      {options("VIEWER")}
                    </select>
                    <button
                      className="primary"
                      disabled={busy || (full && role !== "VIEWER")}
                      onClick={() =>
                        mutate(path + "/invitations", "POST", {
                          username: found.username,
                          role,
                        })
                      }
                    >
                      초대 보내기
                    </button>
                  </div>
                ) : (
                  <p role="status">
                    {
                      {
                        missing: "등록되지 않은 아이디입니다.",
                        member: "이미 참여한 멤버입니다.",
                        pending: "이미 초대했습니다.",
                      }[found.status]
                    }
                  </p>
                ))}
              {full && (
                <p>
                  {space.plan === "starter"
                    ? "Starter에서는 소유자만 편집할 수 있습니다. 다른 사람은 열람자로 초대하세요."
                    : "시트가 모두 사용 또는 예약되어 열람자만 초대할 수 있습니다."}{" "}
                  {owner && (
                    <a href={"/pricing?space=" + space.id}>
                      요금제 및 시트 변경
                    </a>
                  )}
                </p>
              )}
            </>
          )}
          {space.invitations.length > 0 && (
            <h3>수락 대기 · {space.invitations.length}</h3>
          )}
          {space.invitations.map((inv) => (
            <div key={inv.id} className="team-row">
              <b>{inv.username}</b>
              <span>{roles[inv.role]}</span>
              {allowed(inv.role) && (
                <button
                  disabled={busy}
                  onClick={() =>
                    mutate(path + "/invitations/" + inv.id, "DELETE")
                  }
                >
                  초대 취소
                </button>
              )}
            </div>
          ))}
          <h3>멤버 · {space.members.length}</h3>
          {space.members.map((m) => {
            const url = path + "/members/" + m.id;
            return (
              <div key={m.id} className="team-row">
                <b>
                  {m.username}
                  {m.username === me.username ? " (나)" : ""}
                </b>
                {allowed(m.role) ? (
                  <>
                    <select
                      aria-label={m.username + " 역할"}
                      value={m.role}
                      disabled={busy}
                      onChange={(e) =>
                        mutate(url, "PATCH", { role: e.target.value })
                      }
                    >
                      {options(m.role)}
                    </select>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => {
                        if (
                          confirm(
                            m.username +
                              "님을 워크스페이스에서 제거할까요? 별도 보드 공유 권한은 유지됩니다.",
                          )
                        )
                          mutate(url, "DELETE");
                      }}
                    >
                      제거
                    </button>
                  </>
                ) : (
                  <span>{roles[m.role]}</span>
                )}
              </div>
            );
          })}
          {owner && (
            <button
              className="danger"
              disabled={busy}
              onClick={() => {
                if (
                  confirm(
                    "‘" +
                      space.name +
                      "’ 워크스페이스를 삭제할까요? 모든 멤버와 게스트가 보드에 접근할 수 없게 됩니다.",
                  )
                )
                  mutate(path, "DELETE", undefined, "");
              }}
            >
              워크스페이스 삭제
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
