import { useEffect, useState } from "react";
import { History, X } from "lucide-react";
import * as Y from "yjs";
import { Modal } from "./modal";
import { request, sessionKey, message } from "./api";
import { boardAssets } from "./assets";
import { objectStore } from "./objects";
import { output } from "./output";
import type { Shape } from "./geometry";
import "./versions.css";

type Version = {
  id: string;
  name: string;
  createdAt: string;
  author: string;
  automatic: boolean;
};
type Props = {
  id: string;
  generation: number;
  manage: boolean;
  disabled: boolean;
};
export function Versions(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        aria-label="버전 기록"
        title="버전 기록"
        disabled={props.disabled}
        onClick={() => setOpen(true)}
      >
        <History size={18} />
      </button>
      {open && <HistoryDialog {...props} close={() => setOpen(false)} />}
    </>
  );
}
function HistoryDialog({
  id,
  generation,
  manage,
  disabled,
  close,
}: Props & { close: () => void }) {
  const path = "/boards/" + id + "/versions";
  const [list, setList] = useState<Version[]>([]),
    [selected, select] = useState(""),
    [name, rename] = useState("");
  const [busy, setBusy] = useState(true),
    [error, fail] = useState(""),
    [confirm, ask] = useState(false);
  const [preview, show] = useState<{
    url?: string;
    count: number;
    notes: number;
  }>();
  useEffect(() => {
    let live = true;
    request<Version[]>(path)
      .then((rows) => {
        if (live) {
          setList(rows);
          select(rows[0]?.id ?? "");
        }
      })
      .catch((e) => fail(message(e)))
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [path]);
  useEffect(() => {
    if (!selected) return;
    let live = true,
      url: string | undefined;
    const assets = boardAssets(
      id,
      sessionStorage.getItem(sessionKey) ?? undefined,
      () => {},
      () => {},
    );
    async function render() {
      const { state } = await request<{ state: string }>(path + "/" + selected);
      const doc = new Y.Doc();
      let items: Shape[] = [];
      objectStore(doc, (rows) => {
        items = rows;
      });
      Y.applyUpdate(
        doc,
        Uint8Array.from(atob(state), (c) => c.charCodeAt(0)),
      );
      const notes = doc.getMap("reviews").size;
      doc.destroy();
      if (!live) return;
      const images = await assets.ready(
        items.flatMap((s) => (s.type === "image" && s.asset ? [s.asset] : [])),
      );
      const blob = items.length ? await output(items, images, "SVG") : null;
      if (!live) return;
      if (blob) url = URL.createObjectURL(blob);
      show({ url, count: items.length, notes });
    }
    void render().catch((e) => {
      if (live) fail(message(e));
    });
    return () => {
      live = false;
      assets.destroy();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, path, selected]);
  function choose(key: string) {
    if (key !== selected) {
      show(undefined);
      fail("");
      ask(false);
      select(key);
    }
  }
  async function removeVersion() {
    if (
      !selected ||
      !manage ||
      busy ||
      !window.confirm(
        "이 버전을 영구 삭제할까요? 현재 보드는 변경되지 않습니다.",
      )
    )
      return;
    setBusy(true);
    try {
      await request(path + "/" + selected, "DELETE");
      const remaining = list.filter((row) => row.id !== selected);
      setList(remaining);
      choose(remaining[0]?.id ?? "");
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit(restore = false) {
    setBusy(true);
    fail("");
    try {
      if (restore) {
        await request(path + "/" + selected + "/restore", "POST", {
          generation,
        });
        location.reload();
        return;
      }
      const row = await request<Version>(path, "POST", {
        generation,
        name: name.trim(),
      });
      setList((old) => [row, ...old]);
      choose(row.id);
      rename("");
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal label="버전 기록" className="versions" onDismiss={close}>
      <h2>
        버전 기록
        <button aria-label="닫기" onClick={close}>
          <X size={18} />
        </button>
      </h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          aria-label="버전 이름"
          placeholder="버전 이름"
          maxLength={80}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
        <button className="primary" disabled={busy || disabled || !name.trim()}>
          버전 저장
        </button>
      </form>
      <small>자동 백업 포함 {list.length} / 30개 · 보드당 최대 32 MiB</small>
      {error && <p role="alert">{error}</p>}
      {list.length ? (
        <div className="version-body">
          <div className="version-list">
            {list.map((v) => (
              <button
                key={v.id}
                aria-pressed={selected === v.id}
                disabled={busy}
                onClick={() => choose(v.id)}
              >
                <strong>{v.name}</strong>
                <small>
                  {v.author} · {new Date(v.createdAt).toLocaleString("ko-KR")}
                </small>
              </button>
            ))}
          </div>
          <div className="version-preview">
            {preview ? (
              <>
                {preview.url ? (
                  <img alt="버전 미리보기" src={preview.url} />
                ) : (
                  "빈 보드"
                )}
                <p>
                  객체 {preview.count}개 · 댓글 {preview.notes}개
                </p>
              </>
            ) : (
              !error && "미리보기 불러오는 중…"
            )}
            {manage && selected && !confirm && (
              <button disabled={busy} onClick={removeVersion}>
                버전 삭제
              </button>
            )}
            {manage &&
              preview &&
              (confirm ? (
                <>
                  <p>
                    현재 보드를 자동 저장한 뒤 모든 참여자의 보드를 이 버전으로
                    교체합니다. 미전송 변경은 병합되지 않습니다.
                  </p>
                  <button onClick={() => ask(false)}>취소</button>
                  <button
                    className="primary"
                    disabled={disabled || busy}
                    onClick={() => submit(true)}
                  >
                    복원 확정
                  </button>
                </>
              ) : (
                <button disabled={busy || disabled} onClick={() => ask(true)}>
                  이 버전으로 복원
                </button>
              ))}
          </div>
        </div>
      ) : (
        <p>{busy ? "기록 불러오는 중…" : "저장된 버전이 없습니다."}</p>
      )}
    </Modal>
  );
}
