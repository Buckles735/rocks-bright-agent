import { useState, useEffect, useCallback } from "react";
import { api } from "../lib/api.js";

const C = {
  bg: "#0a0f1a", surface: "#161b22", border: "#21262d", text: "#e2e8f0",
  muted: "#718096", dim: "#4a5568", green: "#38a169", gl: "#68d391",
  red: "#e53e3e", orange: "#f6ad55", purple: "#b794f4", blue: "#63b3ed",
};

const SourceBadge = ({ source }) => {
  const m = { reddit: { bg: "#FF4500", l: "Reddit" }, google_alerts: { bg: "#34A853", l: "Google Alert" }, brand24: { bg: "#2563EB", l: "Brand24" }, manual: { bg: "#718096", l: "Manual" } };
  const c = m[source] || { bg: "#666", l: source };
  return <span style={{ background: c.bg, color: "#fff", padding: "2px 8px", borderRadius: "4px", fontSize: "11px", fontWeight: 600, letterSpacing: "0.3px", textTransform: "uppercase" }}>{c.l}</span>;
};

const SegmentBadge = ({ segment }) => {
  if (!segment) return null;
  const m = { Cyclist: { bg: "#1a472a", c: "#6fcf97", i: "\u{1F6B4}" }, Couple: { bg: "#4a1942", c: "#e8a0d8", i: "\u{1F491}" }, Other: { bg: "#2d3748", c: "#a0aec0", i: "\u{1F4CD}" } };
  const s = m[segment] || m.Other;
  return <span style={{ background: s.bg, color: s.c, padding: "3px 10px", borderRadius: "20px", fontSize: "12px", fontWeight: 600 }}>{s.i} {segment}</span>;
};

const TimingBadge = ({ timing }) => {
  if (!timing) return null;
  const m = { Midweek: "#68d391", Weekend: "#f6ad55", Unknown: "#a0aec0" };
  return <span style={{ background: m[timing] + "18", color: m[timing] || "#a0aec0", padding: "3px 10px", borderRadius: "20px", fontSize: "12px", fontWeight: 600 }}>{timing}</span>;
};

const IntentBar = ({ score }) => {
  if (score == null) return null;
  const color = score > 75 ? C.gl : score > 50 ? C.orange : "#fc8181";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <div style={{ flex: 1, height: "6px", background: "#1a202c", borderRadius: "3px", overflow: "hidden" }}>
        <div style={{ width: score + "%", height: "100%", background: color, borderRadius: "3px", transition: "width 0.6s" }} />
      </div>
      <span style={{ fontSize: "13px", fontWeight: 700, color, minWidth: "28px" }}>{score}</span>
    </div>
  );
};

const Btn = ({ children, variant = "primary", loading, style = {}, ...p }) => {
  const s = { primary: { background: C.green, color: "#fff" }, danger: { background: C.red, color: "#fff" }, ghost: { background: "transparent", color: C.muted, border: "1px solid " + C.border }, secondary: { background: "#2d3748", color: C.text } };
  return <button {...p} disabled={loading || p.disabled} style={{ padding: "10px 20px", borderRadius: "8px", border: "none", fontSize: "13px", fontWeight: 600, cursor: loading ? "wait" : "pointer", opacity: loading ? 0.6 : 1, transition: "all 0.15s", ...s[variant], ...style }}>{loading ? "\u23F3 " : ""}{children}</button>;
};

const Card = ({ children, onClick, active, style = {} }) => (
  <div onClick={onClick} style={{ background: C.surface, border: "1px solid " + (active ? C.green : C.border), borderRadius: "12px", padding: "20px", marginBottom: "12px", cursor: onClick ? "pointer" : "default", transition: "border-color 0.15s", ...style }}>
    {children}
  </div>
);

const StatusDot = ({ ok }) => <span style={{ display: "inline-block", width: "8px", height: "8px", borderRadius: "50%", background: ok ? C.gl : C.orange, marginRight: "8px" }} />;

export default function Dashboard() {
  const [view, setView] = useState("signals");
  const [status, setStatus] = useState(null);
  const [signals, setSignals] = useState([]);
  const [edms, setEdms] = useState([]);
  const [selectedEdm, setSelectedEdm] = useState(null);
  const [loading, setLoading] = useState({});
  const [toast, setToast] = useState(null);
  const [manualText, setManualText] = useState("");
  const [settings, setSettings] = useState({});

  const showToast = (msg, type = "success") => { setToast({ msg, type }); setTimeout(() => setToast(null), 4000); };
  const setLK = (k, v) => setLoading(p => ({ ...p, [k]: v }));

  const fetchAll = useCallback(async () => {
    try { setStatus(await api.getStatus()); } catch (e) { console.warn("Status fetch failed:", e.message); }
    try { setSignals(await api.getSignals({ limit: "100" })); } catch (e) { console.warn("Signals fetch failed:", e.message); }
    try { setEdms(await api.getEdms()); } catch (e) { console.warn("EDMs fetch failed:", e.message); }
    try { setSettings(await api.getSettings()); } catch (e) { console.warn("Settings fetch failed:", e.message); }
  }, []);

  useEffect(() => { fetchAll(); const i = setInterval(fetchAll, 30000); return () => clearInterval(i); }, [fetchAll]);

  const handlePollAll = async () => {
    setLK("poll", true);
    try { const r = await api.pollAll(); const t = Object.values(r).reduce((a, v) => a + (v.added || 0), 0); showToast("Scanned all sources \u2014 " + t + " new signals"); await fetchAll(); } catch (e) { showToast(e.message, "error"); }
    setLK("poll", false);
  };

  const handleClassifyAll = async () => {
    setLK("classify", true);
    try { const r = await api.classifyAll(); showToast("Classified " + r.classified + " signals"); await fetchAll(); } catch (e) { showToast(e.message, "error"); }
    setLK("classify", false);
  };

  const handleClassifyOne = async (id) => {
    setLK("c" + id, true);
    try { await api.classifySignal(id); showToast("Signal classified"); await fetchAll(); } catch (e) { showToast(e.message, "error"); }
    setLK("c" + id, false);
  };

  const handleGenerateEdm = async (sid) => {
    setLK("e" + sid, true);
    try { const edm = await api.generateEdm(sid); showToast("EDM generated"); await fetchAll(); setSelectedEdm(edm); setView("edms"); } catch (e) { showToast(e.message, "error"); }
    setLK("e" + sid, false);
  };

  const handleApprove = async (edmId, schedule) => {
    setLK("approve", true);
    try { const r = await api.approveEdm(edmId, schedule); showToast(r.mailchimp_configured ? "Campaign " + r.status + "!" : "Campaign approved \u2014 connect Mailchimp to send"); await fetchAll(); setSelectedEdm(null); } catch (e) { showToast(e.message, "error"); }
    setLK("approve", false);
  };

  const handleReject = async (edmId) => {
    setLK("reject", true);
    try { await api.rejectEdm(edmId); showToast("Campaign rejected"); await fetchAll(); setSelectedEdm(null); } catch (e) { showToast(e.message, "error"); }
    setLK("reject", false);
  };

  const handleAddManual = async () => {
    if (!manualText.trim()) return;
    try { await api.addSignal({ post_text: manualText }); setManualText(""); showToast("Manual signal added"); await fetchAll(); } catch (e) { showToast(e.message, "error"); }
  };

  const newSigs = signals.filter(s => s.status === "new");
  const services = status?.services || {};

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.text, fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {toast && <div style={{ position: "fixed", top: 16, right: 16, zIndex: 999, padding: "12px 20px", borderRadius: "8px", fontSize: "13px", fontWeight: 600, background: toast.type === "error" ? C.red : C.green, color: "#fff", boxShadow: "0 4px 20px rgba(0,0,0,0.3)" }}>{toast.msg}</div>}

      {/* HEADER */}
      <div style={{ background: "#0d1117", borderBottom: "1px solid " + C.border, padding: "12px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", position: "sticky", top: 0, zIndex: 100 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <div style={{ width: 36, height: 36, background: "linear-gradient(135deg, " + C.gl + ", " + C.green + ")", borderRadius: "8px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "16px", fontWeight: 800, color: C.bg }}>TR</div>
          <div>
            <div style={{ fontSize: "15px", fontWeight: 700 }}>The Rocks Bright</div>
            <div style={{ fontSize: "11px", color: C.muted }}>Agentic EDM Automation</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: "4px" }}>
          {[["signals", "\u{1F4E1} Signals (" + signals.length + ")"], ["edms", "\u2709\uFE0F EDMs (" + edms.length + ")"], ["settings", "\u2699\uFE0F Settings"]].map(([v, l]) => (
            <button key={v} onClick={() => { setView(v); setSelectedEdm(null); }} style={{ padding: "8px 16px", borderRadius: "6px", border: "none", fontSize: "13px", fontWeight: 600, cursor: "pointer", background: view === v ? C.green + "25" : "transparent", color: view === v ? C.gl : C.muted }}>{l}</button>
          ))}
        </div>
        <span style={{ fontSize: "12px", color: C.gl, fontWeight: 600, fontFamily: "'DM Mono', monospace", background: C.gl + "15", padding: "4px 10px", borderRadius: "6px" }}>{status ? "\u25CF LIVE" : "\u25CF CONNECTING"}</span>
      </div>

      {/* SERVICE BAR */}
      <div style={{ background: "#0d1117", borderBottom: "1px solid " + C.border, padding: "8px 24px", display: "flex", gap: "16px", fontSize: "11px" }}>
        <span><StatusDot ok={services.reddit} />Reddit</span>
        <span><StatusDot ok={services.google_alerts} />Google Alerts</span>
        <span><StatusDot ok={services.brand24} />Brand24</span>
        <span><StatusDot ok={services.anthropic} />Claude AI</span>
        <span><StatusDot ok={services.mailchimp?.connected} />Mailchimp</span>
        <div style={{ flex: 1 }} />
        <span style={{ color: C.dim }}>{status?.signals?.total_signals || 0} signals \u00B7 {status?.signals?.sent_campaigns || 0} sent</span>
      </div>

      {/* CONTENT */}
      <div style={{ padding: "24px", maxWidth: 1200, margin: "0 auto" }}>

        {/* SIGNALS VIEW */}
        {view === "signals" && (
          <div>
            <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: "wrap", alignItems: "center" }}>
              <Btn onClick={handlePollAll} loading={loading.poll}>{"\u{1F4E1}"} Scan All Sources</Btn>
              <Btn variant="secondary" onClick={handleClassifyAll} loading={loading.classify} disabled={newSigs.length === 0}>{"\u{1F9E0}"} Classify {newSigs.length} New</Btn>
              <div style={{ flex: 1 }} />
              <input value={manualText} onChange={e => setManualText(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAddManual()} placeholder="Paste a post manually..." style={{ background: C.surface, border: "1px solid " + C.border, borderRadius: "8px", padding: "10px 14px", color: C.text, fontSize: "13px", width: 300, outline: "none" }} />
              <Btn variant="ghost" onClick={handleAddManual} style={{ padding: "10px 14px" }}>+ Add</Btn>
            </div>

            {/* Stats */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "12px", marginBottom: "20px" }}>
              {[["Total Signals", signals.length, C.blue], ["Unclassified", newSigs.length, C.orange], ["Classified", signals.filter(s => s.status === "classified").length, C.gl], ["Campaigns Sent", status?.signals?.sent_campaigns || 0, C.purple]].map(([l, v, c], i) => (
                <div key={i} style={{ background: C.surface, border: "1px solid " + C.border, borderRadius: "10px", padding: "16px" }}>
                  <div style={{ fontSize: "11px", color: C.muted, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>{l}</div>
                  <div style={{ fontSize: "28px", fontWeight: 800, color: c, marginTop: "4px" }}>{v}</div>
                </div>
              ))}
            </div>

            {signals.length === 0 ? (
              <Card style={{ textAlign: "center", padding: "60px 20px" }}>
                <div style={{ fontSize: "40px", marginBottom: "12px" }}>{"\u{1F4E1}"}</div>
                <h3 style={{ margin: "0 0 8px", fontWeight: 700 }}>No signals yet</h3>
                <p style={{ color: C.muted, margin: 0 }}>Click "Scan All Sources" or paste a post manually.</p>
              </Card>
            ) : signals.map(sig => (
              <Card key={sig.id}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "10px" }}>
                  <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    <SourceBadge source={sig.source} />
                    <span style={{ fontSize: "12px", color: C.muted }}>{sig.source_author}</span>
                    {sig.status === "new" && <span style={{ background: C.orange + "20", color: C.orange, padding: "2px 8px", borderRadius: "10px", fontSize: "10px", fontWeight: 700 }}>NEW</span>}
                  </div>
                  <span style={{ fontSize: "11px", color: C.dim, fontFamily: "'DM Mono', monospace" }}>
                    {sig.post_date ? new Date(sig.post_date).toLocaleDateString("en-AU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}
                  </span>
                </div>

                <p style={{ margin: "0 0 12px", fontSize: "14px", lineHeight: 1.6, color: "#cbd5e0" }}>
                  &ldquo;{(sig.post_text || "").slice(0, 300)}{(sig.post_text || "").length > 300 ? "..." : ""}&rdquo;
                </p>

                {sig.segment && (
                  <div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "10px", flexWrap: "wrap" }}>
                      <SegmentBadge segment={sig.segment} />
                      <TimingBadge timing={sig.timing} />
                      {sig.compliance_flag ? <span style={{ background: "#e53e3e20", color: "#fc8181", padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 600 }}>{"\u26A0"} Compliance</span> : null}
                    </div>
                    <div style={{ marginBottom: "10px" }}>
                      <div style={{ fontSize: "11px", color: C.muted, marginBottom: "4px", fontWeight: 600 }}>INTENT SCORE</div>
                      <IntentBar score={sig.intent_score} />
                    </div>
                    {sig.hooks && sig.hooks.length > 0 && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginBottom: "12px" }}>
                        {sig.hooks.map((h, j) => <span key={j} style={{ background: "#2d3748", color: C.muted, padding: "2px 8px", borderRadius: "4px", fontSize: "11px" }}>{h}</span>)}
                      </div>
                    )}
                    {sig.suggested_angle && <div style={{ fontSize: "12px", color: C.muted, marginBottom: "12px", fontStyle: "italic" }}>{"\u{1F4A1}"} {sig.suggested_angle}</div>}
                  </div>
                )}

                <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                  {sig.status === "new" && <Btn variant="secondary" onClick={() => handleClassifyOne(sig.id)} loading={loading["c" + sig.id]} style={{ padding: "8px 14px", fontSize: "12px" }}>{"\u{1F9E0}"} Classify</Btn>}
                  {sig.status === "classified" && sig.intent_score >= 30 && <Btn onClick={() => handleGenerateEdm(sig.id)} loading={loading["e" + sig.id]} style={{ padding: "8px 14px", fontSize: "12px" }}>{"\u270D\uFE0F"} Generate EDM {"\u2192"}</Btn>}
                  {sig.status === "edm_drafted" && <Btn variant="ghost" onClick={() => setView("edms")} style={{ padding: "8px 14px", fontSize: "12px" }}>View EDM {"\u2192"}</Btn>}
                  {(sig.status === "sent" || sig.status === "approved") && <span style={{ fontSize: "12px", color: C.gl, fontWeight: 600 }}>{"\u2713"} {sig.status === "sent" ? "Sent" : "Approved"}</span>}
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* EDMS VIEW */}
        {view === "edms" && !selectedEdm && (
          <div>
            <h2 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 16px" }}>EDM Drafts & Campaigns</h2>
            {edms.length === 0 ? (
              <Card style={{ textAlign: "center", padding: "60px 20px" }}>
                <div style={{ fontSize: "40px", marginBottom: "12px" }}>{"\u2709\uFE0F"}</div>
                <h3 style={{ margin: "0 0 8px" }}>No EDMs yet</h3>
                <p style={{ color: C.muted, margin: 0 }}>Classify signals and generate EDMs from the Signals tab.</p>
              </Card>
            ) : edms.map(edm => (
              <Card key={edm.id} onClick={() => setSelectedEdm(edm)}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                  <div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "8px" }}>
                      <SegmentBadge segment={edm.segment} />
                      <span style={{ padding: "3px 10px", borderRadius: "20px", fontSize: "11px", fontWeight: 700, background: (edm.status === "sent" ? C.green : edm.status === "rejected" ? C.red : C.orange) + "20", color: edm.status === "sent" ? C.gl : edm.status === "rejected" ? "#fc8181" : C.orange }}>{edm.status.toUpperCase()}</span>
                    </div>
                    <div style={{ fontSize: "15px", fontWeight: 600, marginBottom: "4px" }}>{(edm.subjects || [])[edm.selected_subject || 0] || "Untitled"}</div>
                    <div style={{ fontSize: "12px", color: C.muted }}>{edm.preheader}</div>
                  </div>
                  <span style={{ fontSize: "11px", color: C.dim }}>{new Date(edm.created_at).toLocaleDateString("en-AU")}</span>
                </div>
              </Card>
            ))}
          </div>
        )}

        {/* EDM DETAIL */}
        {view === "edms" && selectedEdm && (
          <EdmDetail edm={selectedEdm} loading={loading} onBack={() => setSelectedEdm(null)} onApprove={handleApprove} onReject={handleReject} onRefresh={async () => { try { const u = await api.getEdm(selectedEdm.id); setSelectedEdm(u); } catch(e) { console.error(e); } }} />
        )}

        {/* SETTINGS */}
        {view === "settings" && (
          <SettingsPanel settings={settings} status={status} onSave={async (k, v) => { await api.updateSetting(k, v); showToast("Updated " + k); await fetchAll(); }} />
        )}
      </div>
    </div>
  );
}

function EdmDetail({ edm, loading, onBack, onApprove, onReject, onRefresh }) {
  const [selSubj, setSelSubj] = useState(edm.selected_subject || 0);
  const [schedule, setSchedule] = useState("now");
  const [editing, setEditing] = useState(false);
  const [bodyText, setBodyText] = useState(edm.body || "");
  const [viewHtml, setViewHtml] = useState(false);
  const subjects = edm.subjects || [];
  const isDraft = edm.status === "draft";

  const handleSave = async () => {
    await api.updateEdm(edm.id, { body: bodyText, selected_subject: selSubj });
    setEditing(false);
    await onRefresh();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>EDM {"\u2014"} {edm.segment} Segment</h2>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: C.muted }}>{edm.signal_source && ("Triggered by " + edm.signal_source)}{edm.signal_intent && (" (intent: " + edm.signal_intent + "/100)")}</p>
        </div>
        <Btn variant="ghost" onClick={onBack}>{"\u2190"} Back</Btn>
      </div>

      <Card>
        <div style={{ fontSize: "11px", color: C.muted, fontWeight: 700, marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>Subject Lines</div>
        {subjects.map((s, i) => (
          <div key={i} onClick={() => isDraft && setSelSubj(i)} style={{ padding: "10px 14px", borderRadius: "8px", marginBottom: "4px", cursor: isDraft ? "pointer" : "default", background: selSubj === i ? C.green + "20" : "transparent", border: "1px solid " + (selSubj === i ? C.green : "transparent"), color: selSubj === i ? C.gl : C.muted, fontSize: "14px", fontWeight: selSubj === i ? 600 : 400 }}>
            {selSubj === i ? "\u2713 " : "\u25CB "}{s}
          </div>
        ))}
      </Card>

      <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
        <Btn variant={viewHtml ? "ghost" : "secondary"} onClick={() => setViewHtml(false)} style={{ padding: "6px 14px", fontSize: "12px" }}>Text Preview</Btn>
        <Btn variant={viewHtml ? "secondary" : "ghost"} onClick={() => setViewHtml(true)} style={{ padding: "6px 14px", fontSize: "12px" }}>HTML Preview</Btn>
      </div>

      {viewHtml && edm.html_body ? (
        <div style={{ background: "#fff", borderRadius: "12px", overflow: "hidden", marginBottom: "16px" }}>
          <iframe srcDoc={edm.html_body} style={{ width: "100%", height: 600, border: "none" }} title="EDM Preview" />
        </div>
      ) : (
        <div style={{ background: "#fff", color: "#1a202c", borderRadius: "12px", padding: "32px", marginBottom: "16px", fontFamily: "'Georgia', serif", lineHeight: 1.7, maxWidth: 600 }}>
          <div style={{ textAlign: "center", marginBottom: "24px" }}>
            <div style={{ display: "inline-block", background: C.green, color: "#fff", padding: "8px 20px", borderRadius: "6px", fontFamily: "'DM Sans', sans-serif", fontWeight: 700, fontSize: "14px", letterSpacing: "1px" }}>THE ROCKS BRIGHT</div>
          </div>
          <div style={{ color: C.muted, fontSize: "12px", fontFamily: "'DM Sans', sans-serif", marginBottom: "16px" }}>{edm.preheader}</div>

          {editing ? (
            <div>
              <textarea value={bodyText} onChange={e => setBodyText(e.target.value)} style={{ width: "100%", minHeight: 200, border: "2px solid " + C.green, borderRadius: "8px", padding: "12px", fontSize: "15px", lineHeight: 1.7, fontFamily: "'Georgia', serif", resize: "vertical", outline: "none", boxSizing: "border-box" }} />
              <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                <Btn onClick={handleSave}>Save</Btn>
                <Btn variant="ghost" onClick={() => { setBodyText(edm.body); setEditing(false); }}>Cancel</Btn>
              </div>
            </div>
          ) : (
            <div>
              {(edm.body || "").split("\n\n").map((p, i) => <p key={i} style={{ marginBottom: "16px", fontSize: "15px" }}>{p}</p>)}
              {edm.offer_line && <div style={{ background: "#f7fafc", border: "1px dashed #cbd5e0", borderRadius: "8px", padding: "12px 16px", textAlign: "center", marginBottom: "20px", color: "#2d3748", fontSize: "14px", fontFamily: "'DM Sans', sans-serif", fontWeight: 600 }}>{edm.offer_line}</div>}
              <div style={{ textAlign: "center", margin: "24px 0" }}>
                <div style={{ display: "inline-block", background: C.green, color: "#fff", padding: "14px 32px", borderRadius: "8px", fontFamily: "'DM Sans', sans-serif", fontWeight: 700, fontSize: "15px" }}>{edm.cta_text}</div>
              </div>
              {edm.ps_line && <p style={{ fontSize: "13px", color: C.muted, fontStyle: "italic", borderTop: "1px solid #e2e8f0", paddingTop: "16px" }}>P.S. {edm.ps_line}</p>}
              {isDraft && <button onClick={() => setEditing(true)} style={{ background: "none", border: "1px solid #cbd5e0", borderRadius: "6px", padding: "6px 14px", fontSize: "12px", color: C.muted, cursor: "pointer", marginTop: "8px" }}>{"\u270F\uFE0F"} Edit Body</button>}
            </div>
          )}
        </div>
      )}

      {isDraft && (
        <Card>
          <div style={{ fontSize: "11px", color: C.muted, fontWeight: 700, marginBottom: "12px", textTransform: "uppercase", letterSpacing: "1px" }}>Send Schedule</div>
          <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: "wrap" }}>
            {[["now", "Send Now"], ["sunday_7pm", "Sunday 7 PM"], ["monday_730am", "Monday 7:30 AM"]].map(([v, l]) => (
              <button key={v} onClick={() => setSchedule(v)} style={{ padding: "8px 16px", borderRadius: "8px", border: schedule === v ? "2px solid " + C.green : "1px solid " + C.border, background: schedule === v ? C.green + "20" : C.bg, color: schedule === v ? C.gl : C.muted, fontSize: "13px", fontWeight: 600, cursor: "pointer" }}>{l}</button>
            ))}
          </div>
          <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
            <Btn variant="danger" onClick={() => onReject(edm.id)} loading={loading.reject}>{"\u2715"} Reject</Btn>
            <Btn onClick={() => onApprove(edm.id, schedule)} loading={loading.approve} style={{ padding: "12px 32px", boxShadow: "0 0 20px " + C.green + "30" }}>{"\u2713"} Approve & Send</Btn>
          </div>
        </Card>
      )}

      {!isDraft && (
        <Card style={{ textAlign: "center", padding: "30px" }}>
          <div style={{ fontSize: "28px", marginBottom: "8px" }}>{edm.status === "sent" ? "\u2705" : edm.status === "approved" ? "\u{1F4E8}" : "\u274C"}</div>
          <div style={{ fontSize: "16px", fontWeight: 700 }}>{edm.status === "sent" ? "Campaign Sent" : edm.status === "approved" ? "Campaign Approved" : "Campaign Rejected"}</div>
          {edm.mailchimp_campaign_id && <div style={{ fontSize: "12px", color: C.dim, marginTop: "8px" }}>Mailchimp: {edm.mailchimp_campaign_id}</div>}
        </Card>
      )}
    </div>
  );
}

function SettingsPanel({ settings, status, onSave }) {
  const [kw, setKw] = useState("");
  const [sr, setSr] = useState("");

  useEffect(() => {
    if (settings.keywords) setKw(Array.isArray(settings.keywords) ? settings.keywords.join("\n") : String(settings.keywords));
    if (settings.subreddits) setSr(Array.isArray(settings.subreddits) ? settings.subreddits.join("\n") : String(settings.subreddits));
  }, [settings]);

  const Toggle = ({ settingKey, label, desc }) => {
    const on = settings[settingKey] === true || settings[settingKey] === "true";
    return (
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 4px" }}>{label}</h3>
            <p style={{ fontSize: "12px", color: C.dim, margin: 0 }}>{desc}</p>
          </div>
          <button onClick={() => onSave(settingKey, on ? "false" : "true")} style={{ width: 48, height: 28, borderRadius: 14, border: "none", cursor: "pointer", background: on ? C.green : "#4a5568", position: "relative", transition: "background 0.2s" }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: "#fff", position: "absolute", top: 3, left: on ? 23 : 3, transition: "left 0.2s" }} />
          </button>
        </div>
      </Card>
    );
  };

  return (
    <div style={{ maxWidth: 700 }}>
      <h2 style={{ fontSize: "20px", fontWeight: 700, margin: "0 0 20px" }}>Agent Settings</h2>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 12px", textTransform: "uppercase", letterSpacing: "0.5px", color: C.muted }}>Connected Services</h3>
        {status?.services && Object.entries(status.services).map(([n, v]) => (
          <div key={n} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid " + C.border, fontSize: "13px" }}>
            <span style={{ textTransform: "capitalize" }}>{n.replace(/_/g, " ")}</span>
            <span style={{ color: (typeof v === "object" ? v.connected : v) ? C.gl : C.orange }}>{(typeof v === "object" ? v.connected : v) ? "\u2713 Connected" : "\u26A0 Not configured"}</span>
          </div>
        ))}
        <p style={{ fontSize: "12px", color: C.dim, marginTop: "12px", marginBottom: 0 }}>Configure API keys in .env file. See .env.example.</p>
      </Card>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.5px", color: C.muted }}>Monitoring Keywords</h3>
        <p style={{ fontSize: "12px", color: C.dim, margin: "0 0 12px" }}>One per line. Used to search Reddit and filter mentions.</p>
        <textarea value={kw} onChange={e => setKw(e.target.value)} rows={8} style={{ width: "100%", background: C.bg, border: "1px solid " + C.border, borderRadius: "8px", padding: "12px", color: C.text, fontSize: "13px", fontFamily: "'DM Mono', monospace", resize: "vertical", outline: "none", boxSizing: "border-box" }} />
        <div style={{ marginTop: "8px", textAlign: "right" }}>
          <Btn onClick={() => onSave("keywords", kw.split("\n").map(k => k.trim()).filter(Boolean))} style={{ padding: "8px 16px", fontSize: "12px" }}>Save Keywords</Btn>
        </div>
      </Card>

      <Card>
        <h3 style={{ fontSize: "14px", fontWeight: 700, margin: "0 0 8px", textTransform: "uppercase", letterSpacing: "0.5px", color: C.muted }}>Subreddits</h3>
        <p style={{ fontSize: "12px", color: C.dim, margin: "0 0 12px" }}>One per line (no r/ prefix).</p>
        <textarea value={sr} onChange={e => setSr(e.target.value)} rows={6} style={{ width: "100%", background: C.bg, border: "1px solid " + C.border, borderRadius: "8px", padding: "12px", color: C.text, fontSize: "13px", fontFamily: "'DM Mono', monospace", resize: "vertical", outline: "none", boxSizing: "border-box" }} />
        <div style={{ marginTop: "8px", textAlign: "right" }}>
          <Btn onClick={() => onSave("subreddits", sr.split("\n").map(s => s.trim()).filter(Boolean))} style={{ padding: "8px 16px", fontSize: "12px" }}>Save Subreddits</Btn>
        </div>
      </Card>

      <Toggle settingKey="agent_enabled" label="Auto-Polling" desc="Scheduled scanning of all social sources" />
      <Toggle settingKey="auto_classify" label="Auto-Classify" desc="Classify new signals with Claude AI after scanning" />
    </div>
  );
}
