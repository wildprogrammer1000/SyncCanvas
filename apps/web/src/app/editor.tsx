"use client";
import { BrandIcon } from "./brand-icon";
import { Properties } from "./properties";
import { LayerList } from "./layers";
import { request, message } from "./api";
import { Versions } from "./versions";
import { Arrange, ReviewTools } from "./review-ui";
import { Modal } from "./modal";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  Undo2,
  Redo2,
  Frame,
  ArrowRight,
  MousePointer2,
  Hand,
  Circle,
  Scan,
  Square,
  Minus,
  Type,
  Plus,
  Maximize,
  ArrowUp,
  ArrowDown,
  Trash2,
  Share2,
  ChevronLeft,
  X,
  BookOpen,
  Cloud,
  LayoutGrid,
  Copy,
  Eye,
  PenLine,
  Crown,
} from "lucide-react";
import { Invitations } from "./invitations";
import { angleLabel, labels } from "./geometry";
import { mountBoard, colors, initial, type Tool } from "./board";

const roles = { 소유자: Crown, 편집자: PenLine, 열람자: Eye };
type Role = keyof typeof roles | "관리자";
const tools = {
  select: ["선택", MousePointer2],
  pan: ["화면 이동", Hand],
  frame: ["프레임 추가", Frame],
  rect: ["사각형 추가", Square],
  circle: ["원 추가", Circle],
  line: ["선 추가", Minus],
  text: ["텍스트 추가", Type],
} as const;
export function Brand() {
  return (
    <strong className="brand">
      <BrandIcon size={27} />
      SyncCanvas
    </strong>
  );
}
export function Diagram() {
  return (
    <svg viewBox="0 0 440 290" aria-hidden="true">
      <g fill="none" stroke="#938ad1" strokeWidth="2">
        <path d="M100 145H175Q188 145 188 132V78Q188 65 201 65H320M188 135V215Q188 228 201 228H320" />
      </g>
      <circle cx="100" cy="145" r="46" fill="#6756ed" />
      <circle cx="320" cy="65" r="36" fill="#ff855f" />
      <circle cx="320" cy="228" r="36" fill="#13ac90" />
      <rect
        x="46"
        y="91"
        width="108"
        height="108"
        stroke="#6756ed"
        fill="none"
        strokeWidth="2"
      />
      {[46, 154].flatMap((x) =>
        [91, 199].map((y) => (
          <rect
            key={x + ":" + y}
            x={x - 4}
            y={y - 4}
            width="8"
            height="8"
            fill="white"
            stroke="#6756ed"
            strokeWidth="2"
          />
        )),
      )}
      <path
        d="M132 176l14 43 7-17 19-5Z"
        fill="#242042"
        stroke="white"
        strokeWidth="3"
      />
    </svg>
  );
}
export function Demo() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const expired = useCallback(() => {
    history.replaceState(null, "", "/?demo=1");
    setBoard("");
    setError(
      "체험 기간이 끝났거나 보드를 열 수 없습니다. 새 데모 보드를 시작하세요.",
    );
  }, []);
  const [role, setRole] = useState<Role | null>(null),
    [board, setBoard] = useState("");
  useEffect(() => {
    function route() {
      const id = new URLSearchParams(location.search).get("board") || "";
      const room = location.hash.match(/^#room=(demo-[\w-]{43})$/)?.[1];
      setBoard(room ?? (/^test-[a-z0-9-]{1,64}$/.test(id) ? id : ""));
      setError("");
    }
    route();
    window.addEventListener("popstate", route);
    window.addEventListener("hashchange", route);
    return () => {
      window.removeEventListener("popstate", route);
      window.removeEventListener("hashchange", route);
    };
  }, []);
  function navigate(id: string) {
    history.pushState(null, "", "/?demo=1" + (id ? "#room=" + id : ""));
    setBoard(id);
  }
  async function create() {
    setBusy(true);
    setError("");
    try {
      const { id } = await request<{ id: string }>("/demos", "POST");
      navigate(id);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  if (!role)
    return (
      <main className="landing">
        <section className="login">
          <div>
            <Brand />
            <a className="back" href="/login">
              계정 로그인으로 돌아가기
            </a>
            <h1>{board ? "공유 보드 열기" : "데모 로그인"}</h1>
            <p>
              체험할 역할을 선택하세요. 계정 없이 시작하며
              <br />
              {board
                ? "이 링크를 받은 사람과 함께 작업합니다."
                : "각 방문자에게 새 보드가 제공됩니다."}
            </p>
            {Object.entries(roles).map(([name, Icon]) => (
              <button
                className="role"
                key={name}
                onClick={() => setRole(name as Role)}
              >
                <Icon size={18} />
                {name}로 시작
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
          <div className="art dots">
            <Diagram />
          </div>
        </section>
      </main>
    );
  if (!board)
    return (
      <>
        <header>
          <Brand />
          <button className="right" onClick={() => setRole(null)}>
            {role} · 역할 변경
          </button>
        </header>
        <main className="list">
          <h1>
            <LayoutGrid /> 내 보드
          </h1>
          <p>
            체험 보드는 생성 2시간 후 자동 삭제됩니다. 공유 링크가 있는 사람은
            편집할 수 있으니 민감한 정보는 입력하지 마세요.
          </p>
          {error && <p role="alert">{error}</p>}
          <button className="card" disabled={busy} onClick={create}>
            <div className="dots">
              <Diagram />
            </div>
            <b>
              데모 보드 <ArrowRight size={17} />
            </b>
          </button>
        </main>
      </>
    );
  return (
    <Editor
      key={board}
      title={
        board.startsWith("demo-") ? "체험 보드 · 2시간 후 만료" : undefined
      }
      denied={expired}
      name={board}
      role={role}
      leave={() => navigate("")}
      logout={() => setRole(null)}
    />
  );
}
export function Editor({
  generation = 0,
  member = false,
  username,
  title,
  token,
  denied,
  name,
  role,
  leave,
  logout,
}: {
  generation?: number;
  member?: boolean;
  username?: string;
  title?: string;
  token?: string;
  denied?: (changed?: boolean) => void;
  name: string;
  role: Role;
  leave: () => void;
  logout: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<ReturnType<typeof mountBoard> | null>(null);
  const [panel, setPanel] = useState(initial);
  const tool = panel.tool;
  const [modal, show] = useState<
    "공유 설정" | "편집 규칙" | "권한 만료" | null
  >(null);
  const [copy, setCopy] = useState("링크 복사");
  const editable = role !== "열람자";
  useEffect(() => {
    const board = mountBoard(
      canvas.current!,
      name,
      editable,
      setPanel,
      token,
      denied,
      username,
      generation,
    );
    engine.current = board;
    return () => board.destroy();
  }, [name, editable, token, denied, username, generation]);
  useEffect(() => {
    if (!panel.failed && !panel.localWriting) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    const current = location.href;
    function keepDraft() {
      if (location.href !== current) history.pushState(null, "", current);
    }
    window.addEventListener("popstate", keepDraft, true);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("popstate", keepDraft, true);
      window.removeEventListener("beforeunload", warn);
    };
  }, [panel.failed, panel.localWriting]);
  function choose(t: Tool) {
    engine.current?.setTool(t);
  }
  const online = panel.status === "online",
    loading = panel.status === "loading",
    items = panel.items;
  const selectedIds = new Set(panel.selected);
  const item = panel.selected.length
    ? items.find((s) => s.id === panel.selected[0])
    : undefined;
  const canChange = editable && (online || panel.local) && !panel.failed;
  const percent = Math.round(panel.zoom * 100);
  const actions = {
    duplicate: ["복제", Copy],
    delete: ["삭제", Trash2],
    raise: ["앞으로", ArrowUp],
    lower: ["뒤로", ArrowDown],
  } as const;
  return (
    <main className={editable ? "workspace" : "workspace viewing"}>
      <header>
        <button
          aria-label="보드 목록"
          disabled={panel.failed || panel.localWriting}
          onClick={leave}
        >
          <ChevronLeft size={18} />
          <Brand />
        </button>
        <b>{title ?? (name === "demo" ? "데모 보드" : "테스트 보드")}</b>
        <div className="history">
          <button
            aria-label="실행 취소"
            title="실행 취소 (Ctrl/⌘ + Z)"
            disabled={!canChange || !panel.canUndo}
            onClick={() => engine.current?.undo()}
          >
            <Undo2 size={18} />
          </button>
          <button
            aria-label="다시 실행"
            title="다시 실행 (Ctrl/⌘ + Shift + Z)"
            disabled={!canChange || !panel.canRedo}
            onClick={() => engine.current?.undo(true)}
          >
            <Redo2 size={18} />
          </button>
          {member && editable && (
            <Versions
              id={name}
              generation={generation}
              manage={role !== "편집자"}
              disabled={
                !online ||
                panel.syncing ||
                panel.save === "pending" ||
                panel.unsent
              }
            />
          )}
        </div>
        <span
          className="status"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          <Cloud size={17} />
          {panel.failed
            ? "저장 실패"
            : online
              ? panel.syncing
                ? "동기화 중"
                : "실시간 연결됨"
              : loading
                ? "연결 중…"
                : panel.local
                  ? "오프라인"
                  : "연결 끊김"}
          {online &&
            !panel.failed &&
            !panel.syncing &&
            panel.save !== "idle" && (
              <span className={"save " + panel.save}>
                {panel.save === "saved"
                  ? "저장 완료"
                  : panel.save === "error"
                    ? "저장 실패"
                    : "저장 중"}
              </span>
            )}
        </span>
        <details className="people right">
          <summary aria-label={"참여자 " + panel.people.length + "명"}>
            {panel.people.slice(0, 3).map((p) => (
              <span
                className="avatar"
                key={p.id}
                title={p.name}
                style={{ background: p.color }}
              >
                {p.name.slice(0, 1).toUpperCase()}
              </span>
            ))}
            <span>{panel.people.length}명</span>
          </summary>
          <div>
            <b>참여자</b>
            {panel.people.map((p) => (
              <div key={p.id}>
                <i style={{ background: p.color }} />
                {p.name}
                {p.self ? " (나)" : ""}
              </div>
            ))}
          </div>
        </details>
        {token ? (
          <span className="role-name">{role}</span>
        ) : (
          <button disabled={panel.failed} onClick={logout}>
            {role}
          </button>
        )}
        <button onClick={() => show("편집 규칙")}>
          <BookOpen size={17} />
          편집 규칙
        </button>
        <button className="primary" onClick={() => show("공유 설정")}>
          <Share2 size={16} />
          공유
        </button>
      </header>
      <section className="stage dots">
        <canvas
          aria-label="공동 편집 캔버스"
          aria-describedby="canvas-keys"
          aria-keyshortcuts="L"
          onKeyDown={(e) => {
            if (
              e.code === "KeyL" &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              e.currentTarget
                .closest("main")
                ?.querySelector<HTMLButtonElement>(
                  '.layers button[tabindex="0"]',
                )
                ?.focus();
            }
          }}
          tabIndex={0}
          className="dots"
          ref={canvas}
        />
        <span id="canvas-keys" className="a11y-only">
          L 키로 레이어 목록에 이동합니다.{" "}
          {editable
            ? "선택한 객체는 방향키로 1, Shift와 함께 10만큼 이동하고 Delete로 삭제합니다."
            : "열람 전용입니다."}
        </span>
        <span className="a11y-only" aria-live="polite" aria-atomic="true">
          {item
            ? panel.selected.length > 1
              ? "객체 " + panel.selected.length + "개를 선택했습니다."
              : (item.type === "text" ? item.text : labels[item.type]) +
                " 선택, X " +
                Math.round(item.x) +
                ", Y " +
                Math.round(item.y)
            : "선택 없음"}
        </span>
        <ReviewTools
          panel={panel}
          engine={engine.current}
          write={canChange}
          editable={editable && !name.startsWith("demo-")}
        />
        <nav aria-label="캔버스 도구">
          {(Object.keys(tools) as Tool[]).map((t) => {
            const [label, Icon] = tools[t];
            return (
              <button
                key={t}
                title={label}
                aria-label={label}
                aria-pressed={tool === t}
                disabled={t !== "select" && t !== "pan" && !canChange}
                onClick={() => choose(t)}
              >
                <Icon size={21} />
              </button>
            );
          })}
          <button
            title="원점으로"
            aria-label="원점으로"
            onClick={() => engine.current?.reset()}
          >
            <Scan size={20} />
          </button>
        </nav>
        {panel.localError && online && (
          <div className="notice" role="alert">
            오프라인 저장소를 확인하세요.
          </div>
        )}
        {!online ? (
          <div className="notice" aria-live="polite" aria-atomic="true">
            {panel.local
              ? panel.localWriting
                ? "기기에 저장 중…"
                : panel.unsent
                  ? "미전송 변경 있음 · 연결되면 동기화합니다."
                  : "오프라인 편집 가능"
              : loading
                ? "보드를 불러오는 중…"
                : "연결이 끊겨 편집을 멈췄습니다."}
            <button onClick={() => engine.current?.reconnect()}>
              다시 연결
            </button>
          </div>
        ) : panel.save === "error" && !panel.failed ? (
          <div className="notice" role="alert">
            {name.startsWith("demo-")
              ? "임시 저장 실패 · 객체 수를 줄이고 다시 시도하세요."
              : "DB 저장 실패 · 창을 닫지 마세요."}
            {editable && (
              <button onClick={() => engine.current?.retrySave()}>
                다시 저장
              </button>
            )}
          </div>
        ) : panel.failed ? (
          <div className="notice" role="alert">
            저장 실패 체험 · 반투명 원은 이 탭에만 있어요.
            <button onClick={() => engine.current?.retry()}>재시도</button>
            <button onClick={() => engine.current?.discard()}>버리기</button>
          </div>
        ) : panel.assetError ? (
          <div className="notice" role="alert">
            이미지 로드 실패
            <button onClick={() => engine.current?.retryImages()}>
              다시 불러오기
            </button>
          </div>
        ) : panel.simulate ? (
          <div className="notice">다음 원 추가 시 저장 실패를 체험합니다.</div>
        ) : (
          !items.length && (
            <div className="empty">
              <b>빈 보드</b>
              <p>
                {editable
                  ? "하단 도구에서 도형이나 텍스트를 선택해 시작하세요."
                  : "열람 전용 · 편집자가 객체를 추가하면 여기에 표시됩니다."}
              </p>
            </div>
          )
        )}
        <div className="zoom">
          <button
            title="축소"
            aria-label="축소"
            onClick={() => engine.current?.zoom(panel.zoom / 2)}
          >
            <Minus size={16} />
          </button>
          <button
            title="100%로 복원"
            aria-label="배율 초기화"
            onClick={() => engine.current?.zoom(1)}
          >
            {percent || "<1"}%
          </button>
          <button
            title="확대"
            aria-label="확대"
            onClick={() => engine.current?.zoom(panel.zoom * 2)}
          >
            <Plus size={16} />
          </button>
          <button
            title="전체 보기 (Shift + 1)"
            aria-label="전체 보기"
            onClick={() => engine.current?.fitAll()}
          >
            <Maximize size={16} />
          </button>
        </div>
      </section>
      <aside>
        <h2>속성</h2>
        <div className="info">
          {!item ? (
            <p>객체를 선택하면 속성이 표시됩니다.</p>
          ) : (
            <>
              {panel.selected.length > 1 ? (
                <b>{panel.selected.length}개 선택</b>
              ) : (
                <>
                  <b>{labels[item.type]}</b>
                  <div className="metrics">
                    <span>X {Math.round(item.x)}</span>
                    <span>Y {Math.round(item.y)}</span>
                    <span>W {Math.round(item.w)}</span>
                    <span>H {Math.round(item.h)}</span>
                    <span>회전 {angleLabel(item.angle)}</span>
                  </div>
                </>
              )}
              {canChange && (
                <>
                  {(panel.selected.length > 1 || item.type === "group") &&
                    engine.current && (
                      <Arrange
                        engine={engine.current}
                        items={items.filter((s) => selectedIds.has(s.id))}
                      />
                    )}
                  {engine.current && (
                    <Properties
                      all={items}
                      key={panel.selected.join(":")}
                      items={items.filter((s) => selectedIds.has(s.id))}
                      engine={engine.current}
                    />
                  )}
                  {item.type !== "image" && item.type !== "group" && (
                    <div className="swatches">
                      {colors.map((color, i) => (
                        <button
                          key={color}
                          title={
                            ["보라", "주황", "초록", "파랑", "분홍", "먹색"][i]
                          }
                          aria-label={
                            ["보라", "주황", "초록", "파랑", "분홍", "먹색"][i]
                          }
                          aria-pressed={item.color === color}
                          style={{ background: color }}
                          onClick={() => engine.current?.color(color)}
                        />
                      ))}
                    </div>
                  )}
                  <div className="actions">
                    {(Object.keys(actions) as (keyof typeof actions)[]).map(
                      (k) => {
                        const [label, Icon] = actions[k];
                        return (
                          <button
                            key={k}
                            title={label}
                            aria-label={label}
                            onClick={() => engine.current?.action(k)}
                          >
                            <Icon size={16} />
                          </button>
                        );
                      },
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
        <LayerList
          editable={canChange}
          items={items}
          selected={panel.selected}
          engine={engine.current}
        />
        <footer>
          {editable ? "편집 가능" : "열람 전용"} · {token ? role : "데모 세션"}
        </footer>
      </aside>
      {modal && (
        <Modal onDismiss={modal === "권한 만료" ? undefined : () => show(null)}>
          <h2>
            {modal}
            {modal !== "권한 만료" && (
              <button aria-label="닫기" onClick={() => show(null)}>
                <X size={18} />
              </button>
            )}
          </h2>
          {modal === "공유 설정" && token ? (
            <Invitations
              id={name}
              owner={role === "소유자" || role === "관리자"}
            />
          ) : modal === "공유 설정" ? (
            <>
              <p>
                링크를 받은 누구나 역할을 선택하고 편집할 수 있습니다. 체험
                보드는 생성 후 2시간 동안만 유지됩니다.
              </p>
              <input
                readOnly
                onFocus={(e) => e.target.select()}
                value={location.href}
              />
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href);
                    setCopy("복사됨");
                  } catch {
                    setCopy("링크를 직접 복사하세요");
                  }
                }}
              >
                <Copy size={16} />
                {copy}
              </button>
              <p>
                소유자 · 편집 및 공유 관리
                <br />
                편집자 · 객체 편집 가능
                <br />
                열람자 · 선택 및 화면 이동만 가능
              </p>
            </>
          ) : modal === "권한 만료" ? (
            <>
              <p>
                접근 권한이 만료되었습니다. 소유자에게 새 초대를 요청하세요.
              </p>
              <button
                className="primary"
                onClick={() => {
                  leave();
                  logout();
                }}
              >
                로그인으로 돌아가기
              </button>
            </>
          ) : (
            <>
              <p>
                선택 후 모서리로 크기를, 위쪽 핸들로 회전을 조절하세요. Ctrl
                또는 Alt를 누른 채 회전하면 15°씩 맞춥니다. 텍스트는
                더블클릭으로 수정합니다. Shift + Enter는 줄바꿈입니다. Space
                또는 휠 버튼 드래그로 이동하고 Shift + 1로 전체를 봅니다.
                Ctrl/Cmd + D는 복제, Delete는 삭제입니다. 동기화는 DB 저장
                확인과 다릅니다.
              </p>
              <p>
                Shift로 여러 요소를 선택하고 프레임을 만들면 함께 이동·회전할 수
                있습니다. 레이어에서 들여쓴 요소를 선택하면 개별 편집할 수
                있습니다. 프레임 해제는 내용물을 남기고, 삭제는 함께 지웁니다.
              </p>
              <b>공동 편집 규칙</b>
              <p>
                Ctrl/Cmd + Z는 내 편집만 취소하고 Shift를 더하면 다시
                실행합니다. 다른 속성은 모두 유지하고 같은 속성은 Yjs 병합
                결과를 따릅니다. 삭제 후 늦게 도착한 이동은 무시합니다.
              </p>
              {editable && (
                <button
                  disabled={panel.failed}
                  onClick={() => {
                    engine.current?.toggleFailure();
                    choose("circle");
                    show(null);
                  }}
                >
                  {panel.simulate ? "실패 체험 취소" : "저장 실패 체험"}
                </button>
              )}
              {!token && (
                <button
                  disabled={panel.failed}
                  onClick={() => show("권한 만료")}
                >
                  권한 만료 체험
                </button>
              )}
            </>
          )}
        </Modal>
      )}
    </main>
  );
}
