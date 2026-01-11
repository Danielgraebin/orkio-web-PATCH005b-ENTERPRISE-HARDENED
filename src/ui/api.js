export function apiBase() {
  return (window.__ORKIO_ENV__?.VITE_API_BASE_URL || import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
}

export function headers({ token, org, extra = {} }) {
  const h = { "X-Org-Slug": org || "public", ...extra };
  if (token) h["Authorization"] = "Bearer " + token;
  return h;
}

export async function apiFetch(path, { method = "GET", token, org, body } = {}) {
  const opts = { method, headers: headers({ token, org, extra: { "Content-Type": "application/json" } }) };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(apiBase() + path, opts);
  const request_id = res.headers.get("x-request-id") || "";
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const e = new Error(err.detail || res.statusText);
    e.request_id = request_id;
    throw e;
  }
  const data = await res.json();
  return { data, request_id };
}

export async function uploadFile(file, { token, org }) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(apiBase() + "/api/files", {
    method: "POST",
    headers: headers({ token, org }),
    body: form,
  });
  const request_id = res.headers.get("x-request-id") || "";
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const e = new Error(err.detail || res.statusText);
    e.request_id = request_id;
    throw e;
  }
  const data = await res.json();
  return { data, request_id };
}

export async function streamChat({ thread_id, message, top_k, token, org, onDelta, onDone, onError }) {
  const res = await fetch(apiBase() + "/api/chat/stream", {
    method: "POST",
    headers: headers({ token, org, extra: { "Content-Type": "application/json" } }),
    body: JSON.stringify({ thread_id, message, top_k }),
  });
  const request_id = res.headers.get("x-request-id") || "";
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    onError?.({ error: err.detail || res.statusText, request_id });
    return;
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() || "";
    for (const line of lines) {
      if (line.startsWith("data: ")) {
        try {
          const obj = JSON.parse(line.slice(6));
          if (obj.delta) onDelta?.(obj.delta);
          if (obj.done) onDone?.(obj);
          if (obj.error) onError?.(obj);
        } catch {}
      }
    }
  }
}
