import React, { useState, useEffect } from "react";
import { apiBase, apiFetch, uploadFile, streamChat } from "./api.js";

function Tag({ children }) {
  return <span style={{ background:"#f0f0f0", padding:"2px 8px", borderRadius:6, fontSize:12 }}>{children}</span>;
}

export default function App() {
  const [health, setHealth] = useState("...");
  const [token, setToken] = useState(() => localStorage.getItem("orkio_token") || "");
  const [org, setOrg] = useState("public");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [status, setStatus] = useState("");
  const [lastRequestId, setLastRequestId] = useState("");

  const [threads, setThreads] = useState([]);
  const [threadId, setThreadId] = useState("");
  const [messages, setMessages] = useState([]);
  const [files, setFiles] = useState([]);
  const [citations, setCitations] = useState([]);
  const [prompt, setPrompt] = useState("");
  const [topK, setTopK] = useState(6);

  useEffect(() => {
    fetch(apiBase() + "/api/health")
      .then(r => r.json())
      .then(d => setHealth(d.status || "ok"))
      .catch(() => setHealth("offline"));
  }, []);

  useEffect(() => { if (token) { loadThreads(); loadFiles(); } }, [token]);
  useEffect(() => { if (threadId) loadMessages(threadId); }, [threadId]);

  async function loadThreads() {
    try {
      const { data, request_id } = await apiFetch("/api/threads", { token, org });
      setLastRequestId(request_id || "");
      setThreads(data);
    } catch {}
  }

  async function loadMessages(tid) {
    try {
      const { data, request_id } = await apiFetch(`/api/threads/${tid}/messages`, { token, org });
      setLastRequestId(request_id || "");
      setMessages(data);
    } catch {}
  }

  async function loadFiles() {
    try {
      const { data, request_id } = await apiFetch("/api/files", { token, org });
      setLastRequestId(request_id || "");
      setFiles(data);
    } catch {}
  }

  async function register() {
    setStatus("Registrando...");
    try {
      const { request_id } = await apiFetch("/api/auth/register", { method:"POST", org, body:{ org_slug:org, email, name, password:pw } });
      setLastRequestId(request_id || "");
      setStatus("Registrado! Faça login.");
    } catch (e) { setStatus(String(e.message || e) + (e.request_id ? ` | request_id=${e.request_id}` : "")); }
  }

  async function login() {
    setStatus("Entrando...");
    try {
      const { data, request_id } = await apiFetch("/api/auth/login", { method:"POST", org, body:{ org_slug:org, email, password:pw } });
      setLastRequestId(request_id || "");
      setToken(data.access_token);
      localStorage.setItem("orkio_token", data.access_token);
      setStatus("");
    } catch (e) { setStatus(String(e.message || e) + (e.request_id ? ` | request_id=${e.request_id}` : "")); }
  }

  function logout() {
    setToken("");
    localStorage.removeItem("orkio_token");
    setThreads([]); setThreadId(""); setMessages([]); setFiles([]); setCitations([]);
  }

  async function newThread() {
    const { data, request_id } = await apiFetch("/api/threads", { method:"POST", token, org, body:{ title: "Nova conversa" } });
    setLastRequestId(request_id || "");
    await loadThreads();
    setThreadId(data.id);
  }

  async function doUpload(ev) {
    const file = ev.target.files?.[0];
    if (!file) return;
    try {
      const { request_id } = await uploadFile(file, { token, org });
      setLastRequestId(request_id || "");
      await loadFiles();
      alert("Upload OK (indexação automática).");
    } catch (e) {
      alert(String(e.message || e) + (e.request_id ? `\nrequest_id=${e.request_id}` : ""));
    } finally { ev.target.value = ""; }
  }

  async function send() {
    const text = prompt.trim();
    if (!text) return;
    if (!threadId) await newThread();

    setPrompt("");
    setCitations([]);

    setMessages(prev => [...prev, { id: crypto.randomUUID(), role:"user", content:text, created_at: Date.now() }]);
    let assistant = "";
    setMessages(prev => [...prev, { id: "stream", role:"assistant", content:"", created_at: Date.now() }]);

    try {
      await streamChat({
        thread_id: threadId || threads?.[0]?.id,
        message: text,
        top_k: topK,
        token,
        org,
        onDelta: (d) => {
          assistant += d;
          setMessages(prev => prev.map(m => m.id === "stream" ? { ...m, content: assistant } : m));
        },
        onDone: async (obj) => {
          setCitations(obj.citations || []);
          setLastRequestId(obj.request_id || "");
          await loadMessages(threadId || threads?.[0]?.id);
        },
        onError: (err) => {
          const rid = err?.request_id || "";
          setLastRequestId(rid);
          setMessages(prev => prev.map(m => m.id === "stream" ? { ...m, content: assistant + `\n\n[Erro] ${err.error}` + (rid ? `\nrequest_id=${rid}` : "") } : m));
        }
      });
    } catch (e) {
      setLastRequestId(e.request_id || "");
      setMessages(prev => prev.map(m => m.id === "stream" ? { ...m, content: assistant + `\n\n[Erro] ${String(e.message||e)}` + (e.request_id ? `\nrequest_id=${e.request_id}` : "") } : m));
    }
  }

  return (
    <div style={{ display:"grid", gridTemplateColumns:"360px 1fr", height:"100vh", fontFamily:"system-ui" }}>
      <aside style={{ borderRight:"1px solid #ddd", padding:12, overflow:"auto" }}>
        <div style={{ display:"flex", gap:10, alignItems:"center" }}>
          <strong>Orkio</strong>
          <div style={{ flex:1 }} />
          <Tag>API: {health}</Tag>
        </div>
        <div style={{ fontSize:12, color:"#666", marginTop:6 }}>API Base: {apiBase() || "(configure VITE_API_BASE_URL)"}</div>
        {lastRequestId ? <div style={{ fontSize:12, color:"#666", marginTop:6 }}>last request_id: <code>{lastRequestId}</code></div> : null}

        <hr/>

        {!token ? (
          <div style={{ display:"grid", gap:8 }}>
            <input value={org} onChange={e=>setOrg(e.target.value)} placeholder="org_slug" />
            <input value={email} onChange={e=>setEmail(e.target.value)} placeholder="email" />
            <input value={name} onChange={e=>setName(e.target.value)} placeholder="nome (register)" />
            <input value={pw} onChange={e=>setPw(e.target.value)} placeholder="senha (min 8)" type="password" />
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={register}>Registrar</button>
              <button onClick={login}>Login</button>
            </div>
            <div style={{ fontSize:12, color:"#666" }}>{status}</div>
          </div>
        ) : (
          <div style={{ display:"grid", gap:10 }}>
            <div style={{ display:"flex", gap:8, alignItems:"center" }}>
              <Tag>org: {org}</Tag>
              <div style={{ flex:1 }} />
              <button onClick={logout}>Sair</button>
            </div>

            <button onClick={newThread}>+ Nova conversa</button>

            <div style={{ display:"flex", gap:8, alignItems:"center" }}>
              <input type="number" min={0} max={20} value={topK} onChange={e=>setTopK(Number(e.target.value || 0))} style={{ width:90 }} />
              <span style={{ fontSize:12, color:"#666" }}>top_k (RAG)</span>
            </div>

            <div>
              <div style={{ fontSize:12, color:"#666", marginBottom:6 }}>Upload (PDF/DOCX/TXT/MD)</div>
              <input type="file" onChange={doUpload} />
              <div style={{ marginTop:10 }}>
                {files.map(f => (
                  <div key={f.id} style={{ padding:"8px 10px", border:"1px solid #eee", borderRadius:12, marginBottom:8, fontSize:12 }}>
                    {f.filename} ({f.bytes} bytes)
                  </div>
                ))}
              </div>
            </div>

            <hr/>

            <div>
              {threads.map(t => (
                <div key={t.id}
                  onClick={()=>setThreadId(t.id)}
                  style={{ padding:"10px", border:"1px solid #eee", borderRadius:12, marginBottom:8, cursor:"pointer",
                    borderColor: t.id === threadId ? "#999" : "#eee"
                  }}>
                  {t.title}
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>

      <main style={{ display:"grid", gridTemplateRows:"auto 1fr auto", height:"100vh" }}>
        <div style={{ borderBottom:"1px solid #ddd", padding:"10px 12px", display:"flex", alignItems:"center", gap:10 }}>
          <strong>{threadId ? "Conversa" : "Selecione ou crie uma conversa"}</strong>
          <div style={{ flex:1 }} />
          <span style={{ fontSize:12, color:"#666" }}>{threadId ? `id: ${threadId}` : ""}</span>
        </div>

        <div style={{ padding:12, overflow:"auto" }}>
          {messages.map(m => (
            <div key={m.id}
              style={{
                padding:"10px 12px",
                borderRadius:12,
                border:"1px solid " + (m.role === "user" ? "#ddd" : "#eee"),
                marginBottom:10,
                maxWidth: 920,
                whiteSpace:"pre-wrap",
                marginLeft: m.role === "user" ? "auto" : "0"
              }}>
              {m.content}
            </div>
          ))}

          {citations.length > 0 && (
            <div style={{ marginTop: 12, padding:12, border:"1px solid #eee", borderRadius:12 }}>
              <strong style={{ fontSize: 13 }}>Citations (RAG)</strong>
              <div style={{ marginTop: 8, display:"grid", gap:8 }}>
                {citations.map((c, i) => (
                  <div key={i} style={{ fontSize: 12, border:"1px solid #f0f0f0", borderRadius: 12, padding:"8px 10px" }}>
                    <div><b>{c.filename}</b> — score {Number(c.score).toFixed(3)}</div>
                    <div style={{ color:"#666" }}>chunk: {c.chunk_id}</div>
                    <div style={{ marginTop:6 }}>{c.snippet}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div style={{ borderTop:"1px solid #ddd", padding:"10px 12px", display:"flex", gap:8 }}>
          <textarea value={prompt} onChange={e=>setPrompt(e.target.value)} rows={2}
            disabled={!token}
            placeholder={token ? "Digite sua mensagem..." : "Faça login para conversar"}
            style={{ flex:1, padding:10, border:"1px solid #ccc", borderRadius:12 }}
          />
          <button onClick={send} disabled={!token}>Enviar</button>
        </div>
      </main>
    </div>
  );
}
