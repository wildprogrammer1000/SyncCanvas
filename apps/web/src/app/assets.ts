import type { IndexeddbPersistence } from "y-indexeddb";
export function boardAssets(
  board: string,
  token: string | undefined,
  redraw: () => void,
  failed: () => void,
  cache?: IndexeddbPersistence | null,
) {
  const url =
    (process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:4100") +
    "/boards/" +
    encodeURIComponent(board) +
    "/assets";
  const headers: HeadersInit = token
    ? { Authorization: "Bearer " + token }
    : {};
  const active = new AbortController();
  const loaded = new Map<string, HTMLImageElement>(),
    loading = new Map<string, Promise<HTMLImageElement>>(),
    missing = new Set<string>();
  function load(id: string) {
    const existing = loading.get(id);
    if (existing) return existing;
    const task = (async () => {
      const key = "asset:" + id;
      let blob: Blob;
      try {
        const res = await fetch(url + "/" + encodeURIComponent(id), {
          headers,
          signal: active.signal,
        });
        if (!res.ok) throw Error("이미지를 불러올 수 없습니다.");
        blob = await res.blob();
        if (cache && !active.signal.aborted)
          void blob
            .arrayBuffer()
            .then((bytes) => cache.set(key, bytes))
            .catch(() => {});
      } catch (error) {
        if (!cache || !(error instanceof TypeError) || active.signal.aborted)
          throw error;
        const stored = await cache.get(key);
        if (!(stored instanceof ArrayBuffer)) throw error;
        blob = new Blob([stored], { type: "image/" + id.split(".").pop() });
      }
      const image = new Image();
      image.src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(Error("이미지를 읽지 못했습니다."));
        reader.readAsDataURL(blob);
      });
      await image.decode();
      if (!active.signal.aborted) {
        loaded.set(id, image);
        redraw();
      }
      return image;
    })();
    loading.set(id, task);
    task.catch(() => {
      missing.add(id);
      if (!active.signal.aborted) failed();
    });
    return task;
  }
  return {
    async upload(file: File, signal: AbortSignal) {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        !file.size ||
        file.size > 5 * 1024 * 1024
      )
        throw Error("5 MB 이하의 PNG, JPEG, WebP 파일을 선택하세요.");
      const body = new FormData();
      body.append("image", file);
      const res = await fetch(url, { method: "POST", headers, body, signal });
      if (!res.ok)
        throw Error(
          (await res.json().catch(() => null))?.message ||
            "업로드하지 못했습니다. 연결을 확인하세요.",
        );
      const { id } = await res.json();
      if (missing.delete(id)) loading.delete(id);
      const image = await load(id);
      return { id, image };
    },
    get(id?: string) {
      if (!id) return;
      void load(id);
      return loaded.get(id);
    },
    async ready(ids: string[]) {
      await Promise.all(ids.map(load));
      return loaded;
    },
    retry() {
      for (const id of missing) loading.delete(id);
      missing.clear();
      redraw();
    },
    destroy() {
      active.abort();
      loaded.clear();
      loading.clear();
    },
  };
}
