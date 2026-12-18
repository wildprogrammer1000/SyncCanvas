import { clearOffline } from "./offline";
import { Modal } from "./modal";
import { useState, useEffect, useRef } from "react";
import {
  BookOpen,
  CreditCard,
  Info,
  X,
  Mail,
  Archive,
  Trash2,
  Folder,
  LayoutGrid,
  Users,
  Plus,
  MoreHorizontal,
  PanelsTopLeft,
  LogOut,
} from "lucide-react";
import plans from "../../../api/src/plans.json";
import { TeamDialog } from "./team";
import { Brand } from "./editor";
import {
  request,
  message,
  sessionKey,
  type Space,
  roles,
  type Account,
  type Board,
  type Item,
} from "./api";

const empty: Space = {
  id: "",
  name: "워크스페이스 없음",
  role: "VIEWER",
  plan: "starter",
  annual: false,
  seats: 0,
  used: 0,
  reserved: 0,
  members: [],
  invitations: [],
  folders: [],
  boards: [],
};
export function Dashboard({ account }: { account: Account }) {
  const [me, setMe] = useState(account),
    [spaceId, setSpace] = useState(
      () => sessionStorage.getItem("sync.space") ?? "",
    ),
    [filter, filterBy] = useState("all");
  const [modal, show] = useState<
      | "새 보드"
      | "새 폴더"
      | "새 워크스페이스"
      | "보드 관리"
      | "보드 삭제"
      | null
    >(null),
    [target, setTarget] = useState<Board>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [team, setTeam] = useState<"inbox" | "members" | "info" | null>(null);
  const space =
    me.spaces.find((s) => s.id === spaceId) ??
    me.spaces.find((s) => s.role === "OWNER") ??
    me.spaces[0] ??
    empty;
  const manage = space.role === "OWNER" || space.role === "ADMIN",
    write = space.role !== "VIEWER";
  const seq = useRef(0);
  async function refresh(id?: string) {
    const version = ++seq.current;
    const next = await request<Account>("/me");
    if (version !== seq.current) return;
    setMe(next);
    if (id !== undefined) {
      setSpace(id);
      filterBy("all");
    }
  }
  useEffect(() => {
    sessionStorage.setItem("sync.space", space.id);
  }, [space.id]);
  useEffect(() => {
    if (spaceId !== space.id) {
      setSpace(space.id);
      filterBy("all");
      if (team !== "inbox") setTeam(null);
      show(null);
    }
    if (!manage && filter === "archive") filterBy("all");
  }, [me, spaceId, space.id, manage, filter, team]);
  useEffect(() => {
    function reload() {
      if (!document.hidden) void refresh().catch((e) => setError(message(e)));
    }
    window.addEventListener("focus", reload);
    const timer = window.setInterval(reload, 10000);
    return () => {
      window.removeEventListener("focus", reload);
      clearInterval(timer);
      seq.current++;
    };
  }, []);

  function openTeam(tab: "inbox" | "members" | "info") {
    setTeam(tab);
    void refresh().catch((e) => setError(message(e)));
  }
  const folder = space.folders.find((f) => f.id === filter);
  const archived = filter === "archive",
    shared = filter === "shared";
  const visible = shared
    ? me.shared
    : space.boards.filter(
        (b) => b.archived === archived && (!folder || b.folderId === folder.id),
      );
  const heading =
    folder?.name ??
    (archived ? "보관함" : shared ? "공유받은 보드" : "모든 보드");
  async function save(data: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const path = "/workspaces/" + space.id;
      if (modal === "새 워크스페이스") {
        const item = await request<Item>("/workspaces", "POST", data);
        await refresh();
        setSpace(item.id);
        filterBy("all");
      } else if (modal === "새 폴더") {
        const item = await request<Item>(path + "/folders", "POST", data);
        await refresh();
        filterBy(item.id);
      } else if (modal === "새 보드") {
        const item = await request<Item>(path + "/boards", "POST", {
          ...data,
          folderId: folder?.id,
        });
        location.assign("/?board=" + item.id);
        return;
      } else if (target) {
        await request("/boards/" + target.id, "PATCH", data);
        await refresh();
      }
      show(null);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function deleteBoard(board: Board) {
    setBusy(true);
    setError("");
    try {
      await request("/boards/" + board.id, "DELETE");
      ++seq.current;
      setMe((current) => ({
        ...current,
        spaces: current.spaces.map((s) =>
          s.id === space.id
            ? { ...s, boards: s.boards.filter((b) => b.id !== board.id) }
            : s,
        ),
      }));
      show(null);
      await clearOffline(me.username, board.id).catch(() =>
        setError(
          "보드는 삭제됐지만 이 기기에 오프라인 사본이 남아 있을 수 있습니다.",
        ),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function open(mode: typeof modal, board?: Board) {
    setTarget(board);
    setError("");
    show(mode);
  }
  return (
    <>
      <header>
        <Brand />
        <button
          className="right mailbox"
          aria-label={`받은 초대 ${me.inbox.length}개`}
          title="우편함"
          onClick={() => openTeam("inbox")}
        >
          <Mail size={23} />
          {me.inbox.length > 0 && (
            <span className="inbox-badge" aria-hidden="true">
              {me.inbox.length}
            </span>
          )}
        </button>
        <span>{me.username}</span>
        <button
          title="이 계정의 기기 내 오프라인 사본도 삭제합니다."
          onClick={async () => {
            try {
              await request("/logout", "POST");
              sessionStorage.removeItem(sessionKey);
              sessionStorage.removeItem("sync.space");
              try {
                await clearOffline(me.username);
              } catch {
                window.alert(
                  "로그아웃했습니다. 오프라인 사본이 남아 있을 수 있으니 다른 탭을 닫고 이 사이트의 저장 데이터를 삭제하세요.",
                );
              }
              location.replace("/login");
            } catch (e) {
              setError(message(e));
            }
          }}
        >
          <LogOut size={16} />
          로그아웃
        </button>
      </header>
      <main className="dashboard">
        <aside>
          {space.id && (
            <select
              aria-label="워크스페이스"
              value={space.id}
              onChange={(e) => {
                setSpace(e.target.value);
                filterBy("all");
              }}
            >
              {me.spaces.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {space.id && (
            <button onClick={() => openTeam("info")} aria-haspopup="dialog">
              <Info size={17} />
              워크스페이스 정보
            </button>
          )}
          {space.id && (
            <button aria-label="멤버 관리" onClick={() => openTeam("members")}>
              <Users size={17} />
              멤버 관리{" "}
              <span className="seats right">
                {space.used}/{space.seats}석
              </span>
            </button>
          )}
          <a
            className="dashboard-link billing-link"
            href={space.id ? "/pricing?space=" + space.id : "/pricing"}
          >
            <CreditCard size={17} />
            요금제{" "}
            {space.id && (
              <span className="seats right">{plans[space.plan].name}</span>
            )}
          </a>
          <a className="dashboard-link" href="/docs">
            <BookOpen size={17} />
            기술 문서
          </a>
          <button onClick={() => open("새 워크스페이스")}>
            <Plus size={16} />새 워크스페이스
          </button>
          <hr />
          <button
            aria-pressed={filter === "all"}
            onClick={() => filterBy("all")}
          >
            <LayoutGrid size={17} />
            모든 보드
          </button>
          <button aria-pressed={shared} onClick={() => filterBy("shared")}>
            <Users size={17} />
            공유받은 보드
          </button>
          {manage && (
            <button aria-pressed={archived} onClick={() => filterBy("archive")}>
              <Archive size={17} />
              보관함
            </button>
          )}
          <hr />
          <div className="row">
            <b>폴더</b>
            {write && (
              <button aria-label="새 폴더" onClick={() => open("새 폴더")}>
                <Plus size={17} />
              </button>
            )}
          </div>
          {space.folders.map((f) => (
            <button
              key={f.id}
              aria-pressed={filter === f.id}
              onClick={() => filterBy(f.id)}
            >
              <Folder size={17} />
              {f.name}
            </button>
          ))}
        </aside>
        <section>
          <div className="row">
            <h1>{heading}</h1>
            {write && !shared && !archived && (
              <button className="primary" onClick={() => open("새 보드")}>
                <Plus size={16} />새 보드
              </button>
            )}
          </div>
          {!modal && error && <p role="alert">{error}</p>}
          {!visible.length ? (
            <div className="blank dots">
              <PanelsTopLeft size={38} />
              <b>
                {shared
                  ? "공유받은 보드가 없습니다"
                  : archived
                    ? "보관함이 비어 있습니다"
                    : "아직 보드가 없습니다"}
              </b>
              <p>
                {shared
                  ? "아이디로 초대받거나 공유 링크로 연 보드가 여기에 표시됩니다."
                  : archived
                    ? "보관한 보드를 여기서 복원할 수 있습니다."
                    : !space.id
                      ? "새 워크스페이스를 만들거나 초대를 수락하세요."
                      : write
                        ? "새 보드를 만들어 첫 작업을 시작하세요."
                        : "멤버가 보드를 만들면 여기에 표시됩니다."}
              </p>
            </div>
          ) : (
            <div className="cards">
              {visible.map((b) => (
                <article key={b.id}>
                  <button
                    className="thumb dots"
                    onClick={() =>
                      archived
                        ? open("보드 관리", b)
                        : location.assign("/?board=" + b.id)
                    }
                  >
                    <PanelsTopLeft size={32} />
                    {b.name}
                  </button>
                  <div className="row">
                    <p>
                      {shared
                        ? "공유됨"
                        : (space.folders.find((f) => f.id === b.folderId)
                            ?.name ?? "폴더 없음")}{" "}
                      · {new Date(b.updatedAt).toLocaleDateString("ko-KR")}
                    </p>
                    {manage && !shared && (
                      <button
                        aria-label={b.name + " 관리"}
                        onClick={() => open("보드 관리", b)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
      {team === "info" && space.id && (
        <Modal
          className="space-info"
          label="워크스페이스 정보"
          onDismiss={() => setTeam(null)}
        >
          <h2>
            워크스페이스 정보
            <button aria-label="닫기" onClick={() => setTeam(null)}>
              <X size={19} />
            </button>
          </h2>
          <h3>{space.name}</h3>
          <dl>
            <dt>소유자</dt>
            <dd>
              {space.members.find((m) => m.role === "OWNER")?.username ?? "—"}
            </dd>
            <dt>내 역할</dt>
            <dd>{roles[space.role]}</dd>
            <dt>멤버</dt>
            <dd>{space.members.length}명</dd>
            <dt>보드 · 폴더</dt>
            <dd>
              {space.boards.filter((b) => !b.archived).length}개 ·{" "}
              {space.folders.length}개
            </dd>
            <dt>요금제</dt>
            <dd>
              {plans[space.plan].name} ·{" "}
              {space.plan === "starter"
                ? "무료"
                : space.annual
                  ? "연간"
                  : "월간"}
            </dd>
            <dt>편집 시트</dt>
            <dd>
              {space.used} / {space.seats}석 사용
            </dd>
            <dt>초대 예약</dt>
            <dd>
              {space.reserved}석 · 남은 시트{" "}
              {space.seats - space.used - space.reserved}석
            </dd>
          </dl>
          <div className="row">
            <a href={"/pricing?space=" + space.id}>요금제 보기</a>
            <button className="primary" onClick={() => openTeam("members")}>
              <Users size={16} />
              {manage ? "멤버 관리" : "멤버 보기"}
            </button>
          </div>
        </Modal>
      )}
      {(team === "members" || team === "inbox") && (
        <TeamDialog
          key={space.id + space.role}
          space={space}
          me={me}
          inbox={team === "inbox"}
          close={() => setTeam(null)}
          refresh={refresh}
        />
      )}
      {modal === "보드 삭제" && target && (
        <Modal
          key="delete"
          className="delete-board"
          label="보드 삭제"
          onDismiss={busy ? undefined : () => open("보드 관리", target)}
        >
          <h2>보드를 삭제할까요?</h2>
          <p>
            <strong>{target.name}</strong> 보드와 모든 버전이 영구 삭제되고 공유
            링크도 사용할 수 없게 됩니다. 이 작업은 되돌릴 수 없습니다.
          </p>
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button
              className="right"
              autoFocus
              disabled={busy}
              onClick={() => open("보드 관리", target)}
            >
              취소
            </button>
            <button
              className="confirm-delete"
              disabled={busy}
              onClick={() => deleteBoard(target)}
            >
              {busy ? "삭제 중…" : "영구 삭제"}
            </button>
          </div>
        </Modal>
      )}
      {modal && modal !== "보드 삭제" && (
        <Modal onDismiss={busy ? undefined : () => show(null)}>
          <h2>{modal}</h2>
          <form
            className="manage"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void save({
                name: data.get("name"),
                ...(target ? { folderId: data.get("folderId") || null } : {}),
              });
            }}
          >
            <label>
              이름
              <input
                required
                name="name"
                maxLength={80}
                autoFocus
                defaultValue={target?.name}
                placeholder={modal + " 이름"}
              />
            </label>
            {target && (
              <label>
                폴더
                <select name="folderId" defaultValue={target.folderId ?? ""}>
                  <option value="">폴더 없음</option>
                  {space.folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {error && <p role="alert">{error}</p>}
            {target && manage && (
              <button
                className="delete-action"
                type="button"
                disabled={busy}
                onClick={() => open("보드 삭제", target)}
              >
                <Trash2 size={16} />
                보드 삭제
              </button>
            )}
            <div className="row">
              {target && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => save({ archived: !target.archived })}
                >
                  {target.archived ? "복원" : "보관"}
                </button>
              )}
              <button
                className="right"
                type="button"
                disabled={busy}
                onClick={() => show(null)}
              >
                취소
              </button>
              <button className="primary" disabled={busy}>
                {target ? "저장" : "만들기"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
