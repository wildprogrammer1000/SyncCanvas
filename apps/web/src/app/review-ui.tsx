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
        <button disabled={count < 2} onClick={() => engine.organize("group")}>
          <Group size={15} />
          그룹화
        </button>
        <button
          disabled={!items.some((s) => s.group)}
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
                "휠": "확대·축소",
                "Shift + 1": "전체 보기",
                "Ctrl/⌘ + 0": "100% 배율",
                "Ctrl/⌘ + G": "그룹화",
                "Ctrl/⌘ + Shift + G": "그룹 해제",
                "Alt + 드래그": "스냅 없이 이동",
                "Ctrl/⌘ + D": "복제",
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
          ) : null}
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  );
}
