import { useEffect, useRef, useState } from "react";
import {
  Download,
  ImagePlus,
  MessageSquare,
  X,
  Keyboard,
  Group,
  Ungroup,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  AlignHorizontalSpaceAround,
  AlignVerticalSpaceAround,
} from "lucide-react";
import { Modal } from "./modal";
import { labels, type Shape } from "./geometry";
import { alignment, units, type Align } from "./arrange";
import type { mountBoard, initial } from "./board";
import { message } from "./api";
import "./review.css";

type Engine = ReturnType<typeof mountBoard>;
const icons = {
  l: AlignStartVertical,
  cx: AlignCenterVertical,
  r: AlignEndVertical,
  t: AlignStartHorizontal,
  cy: AlignCenterHorizontal,
  b: AlignEndHorizontal,
  x: AlignHorizontalSpaceAround,
  y: AlignVerticalSpaceAround,
};
export function Arrange({ items, engine }: { items: Shape[]; engine: Engine }) {
  const count = units(items).length;
  return (
    <div className="arrange">
      <div className="row">
        <button
          disabled={
            count < 2 ||
            items.some((s) => (s.parent || "") !== (items[0]!.parent || ""))
          }
          onClick={() => engine.organize("group")}
        >
          <Group size={15} />
          그룹화
        </button>
        <button
          disabled={items.length !== 1 || items[0]?.type !== "group"}
          onClick={() => engine.organize("ungroup")}
        >
          <Ungroup size={15} />
          그룹 해제
        </button>
      </div>
      <div className="align-grid">
        {(Object.keys(alignment) as Align[]).map((mode) => {
          const Icon = icons[mode];
          return (
            <button
              key={mode}
              aria-label={alignment[mode]}
              title={alignment[mode]}
              disabled={count < (mode === "x" || mode === "y" ? 3 : 2)}
              onClick={() => engine.organize(mode)}
            >
              <Icon size={17} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
type Panel = typeof initial;
const layer = (s: Shape, i: number) =>
  s.type === "text" ? s.text : labels[s.type] + " " + (i + 1);
function Comments({
  panel,
  engine,
  write,
  close,
}: {
  panel: Panel;
  engine: Engine;
  write: boolean;
  close: () => void;
}) {
  const [target, select] = useState(panel.selected[0] || "");
  const [text, setText] = useState("");
  const [filter, setFilter] = useState("all");
  const self = panel.people.find((p) => p.self)?.name;
  const names = new Map(panel.items.map((s, i) => [s.id, layer(s, i)]));
  const id = names.has(target) ? target : "";
  const notes = panel.notes.filter(
    (n) =>
      names.has(n.objectId) &&
      (!id || n.objectId === id) &&
      (filter === "all" ||
        (filter === "open" && !n.resolved) ||
        (filter === "me" && self && mentions(n.text, self))),
  );
  const others = panel.people.filter((p) => !p.self);
  return (
    <>
      <label>
        댓글 대상
        <select
          value={id}
          onChange={(e) => {
            select(e.target.value);
            setText("");
          }}
        >
          <option value="">전체 객체</option>
          {panel.items.map((s, i) => (
            <option key={s.id} value={s.id}>
              {layer(s, i)}
            </option>
          ))}
        </select>
      </label>
      {write && id ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!text.trim()) return;
            engine.comment(id, text);
            setText("");
            setFilter("all");
          }}
        >
          <textarea
            required
            maxLength={1000}
            placeholder="의견을 남기거나 @아이디로 멘션하세요."
            aria-label="댓글 내용"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row">
            {others.length > 0 && (
              <select
                value=""
                aria-label="참여자 멘션"
                onChange={(e) =>
                  setText(
                    (text + " @" + e.target.value + " ")
                      .trimStart()
                      .slice(0, 1000),
                  )
                }
              >
                <option value="" disabled>
                  @ 참여자
                </option>
                {others.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <button className="primary right" disabled={!text.trim()}>
              댓글 등록
            </button>
          </div>
        </form>
      ) : (
        <p>
          {write
            ? "객체를 선택하면 댓글을 남길 수 있습니다."
            : "열람 전용 · 댓글을 읽을 수 있습니다."}
        </p>
      )}
      <div className="review-filter">
        {[
          ["all", "전체"],
          ["open", "미해결"],
          ["me", "내 멘션"],
        ].map(([key, label]) => (
          <button
            key={key}
            aria-pressed={filter === key}
            onClick={() => setFilter(key!)}
          >
            {label}
          </button>
        ))}
      </div>
      {!notes.length && <p>표시할 댓글이 없습니다.</p>}
      {notes.map((n) => (
        <article key={n.id} className="review-note">
          <div className="row">
            <strong>{n.author}</strong>
            <small>{n.resolved ? "해결됨" : "미해결"}</small>
          </div>
          <p>
            {n.text
              .split(/(@(?:게스트 \d{1,4}|[가-힣a-zA-Z0-9_]+))/g)
              .map((v, i) => (i % 2 ? <mark key={i}>{v}</mark> : v))}
          </p>
          <div className="row">
            <button
              title="객체로 이동"
              onClick={() => {
                close();
                engine.locate(n.objectId);
              }}
            >
              {names.get(n.objectId)}
            </button>
            {write && (
              <button onClick={() => engine.resolve(n.id, !n.resolved)}>
                {n.resolved ? "다시 열기" : "해결"}
              </button>
            )}
          </div>
        </article>
      ))}
    </>
  );
}
function mentions(text: string, name: string) {
  return text
    .match(/@(?:게스트 \d{1,4}|[가-힣a-zA-Z0-9_]+)/g)
    ?.some((v) => v.toLowerCase() === "@" + name.toLowerCase());
}
export function ReviewTools({
  panel,
  engine,
  write,
  editable,
}: {
  panel: Panel;
  engine: Engine | null;
  write: boolean;
  editable: boolean;
}) {
  const [mode, setMode] = useState<
    "댓글" | "내보내기" | "단축키" | "이미지 추가" | null
  >(null);
  const [selection, setSelection] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File>();
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  function close() {
    controller.current?.abort();
    setMode(null);
    setBusy(false);
    setFile(undefined);
    setError("");
  }
  async function upload(image: File) {
    if (!engine) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    setFile(image);
    try {
      await engine.upload(image, abort.signal);
      if (!abort.signal.aborted) close();
    } catch (e) {
      if (!abort.signal.aborted) {
        setBusy(false);
        setError(message(e));
      }
    }
  }
  async function download(format: "PNG" | "SVG") {
    if (!engine) return;
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setError("");
    try {
      const blob = await engine.exportFile(format, selection);
      if (abort.signal.aborted) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download =
        "SyncCanvas-" +
        (selection ? "selection" : "board") +
        "." +
        format.toLowerCase();
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      close();
    } catch (e) {
      if (!abort.signal.aborted) {
        setBusy(false);
        setError(message(e));
      }
    }
  }
  const count = panel.notes.filter(
    (n) => !n.resolved && panel.items.some((s) => s.id === n.objectId),
  ).length;
  return (
    <div className="review-tools">
      {editable && (
        <button
          aria-label="이미지 추가"
          title="이미지 추가"
          disabled={!write || panel.status !== "online"}
          onClick={() => setMode("이미지 추가")}
        >
          <ImagePlus size={19} />
        </button>
      )}
      <button
        aria-label="댓글"
        title="댓글"
        disabled={!engine}
        onClick={() => setMode("댓글")}
      >
        <MessageSquare size={18} />
        {count > 0 && <span>{count}</span>}
      </button>
      <button
        aria-label="내보내기"
        title="내보내기"
        disabled={!panel.items.length}
        onClick={() => {
          setSelection(false);
          setMode("내보내기");
        }}
      >
        <Download size={19} />
      </button>
      <button
        aria-label="단축키"
        title="단축키"
        onClick={() => setMode("단축키")}
      >
        <Keyboard size={20} />
      </button>
      {mode && (
        <Modal label={mode} className="review-modal" onDismiss={close}>
          <h2>
            {mode}
            <button aria-label="닫기" onClick={close}>
              <X size={18} />
            </button>
          </h2>
          {mode === "단축키" ? (
            <dl>
              {Object.entries({
                "Shift + 클릭": "다중 선택",
                "Space + 드래그": "화면 이동",
                "휠 / 두 손가락": "확대·축소",
                "Shift + 1": "전체 보기",
                "Ctrl/⌘ + 0": "100% 배율",
                F: "빈 프레임 그리기",
                "Shift + A": "자동 레이아웃",
                "Enter / Shift + Enter": "하위 / 상위 레이어",
                "Ctrl/⌘ + 클릭": "내부 직접 선택",
                "Ctrl/⌘ + Alt + G": "프레임 만들기",
                "Ctrl 또는 Alt + 회전": "15°씩 회전",
                "Ctrl/⌘ + G": "그룹화",
                "Ctrl/⌘ + Shift + G": "그룹 해제",
                "Alt + 드래그": "스냅 없이 이동",
                "Ctrl/⌘ + D": "복제",
                L: "캔버스에서 레이어 목록으로",
                "↑ ↓ · Home · End": "레이어 탐색",
                "Enter · Space": "레이어 선택 후 캔버스로",
                "방향키 · Shift + 방향키": "선택 객체 1 · 10 이동",
                Delete: "삭제",
                "Ctrl/⌘ + Z": "실행 취소",
                "Ctrl/⌘ + Shift + Z": "다시 실행",
                "Shift + Enter": "텍스트 줄바꿈",
                Esc: "조작 취소 · 선택 해제",
              }).map(([key, desc]) => (
                <div className="row" key={key}>
                  <dt>
                    <kbd>{key}</kbd>
                  </dt>
                  <dd>{desc}</dd>
                </div>
              ))}
            </dl>
          ) : mode === "댓글" && engine ? (
            <Comments
              panel={panel}
              engine={engine}
              write={write}
              close={close}
            />
          ) : mode === "이미지 추가" ? (
            <>
              <p>PNG · JPEG · WebP / 최대 5 MB, 1,600만 화소</p>
              <input
                type="file"
                aria-label="이미지 파일"
                accept="image/png,image/jpeg,image/webp"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void upload(f);
                }}
              />
              {busy && <p role="status">이미지를 올리는 중…</p>}
              <div className="row">
                <button onClick={close}>취소</button>
                {file && error && (
                  <button className="primary" onClick={() => upload(file)}>
                    재시도
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <label>
                내보낼 범위
                <select
                  value={selection ? "selected" : "all"}
                  onChange={(e) => setSelection(e.target.value === "selected")}
                  disabled={busy}
                >
                  <option value="all">
                    전체 보드 ({panel.items.length}개)
                  </option>
                  <option value="selected" disabled={!panel.selected.length}>
                    선택 영역 ({panel.selected.length}개)
                  </option>
                </select>
              </label>
              <p>
                흰색 배경에 16px 여백을 더합니다. 선택 표시, 댓글, 커서는
                포함되지 않습니다.
              </p>
              <div className="row">
                <small>
                  SVG는 편집 가능한 텍스트로 저장됩니다. 뷰어에 따라 서체가
                  달라질 수 있습니다.
                </small>
                {(["PNG", "SVG"] as const).map((f) => (
                  <button
                    className="primary"
                    disabled={busy}
                    key={f}
                    onClick={() => download(f)}
                  >
                    <Download size={17} />
                    {f} 저장
                  </button>
                ))}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  );
}
