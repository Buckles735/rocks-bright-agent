import { useState, useEffect, useRef } from "react";

// --- MOCK DATA ---
const MOCK_POSTS = [
  {
    id: 1,
    text: "Planning a midweek ride from Bright to Harrietville next Tuesday with the crew. Anyone know good accommodation that's bike-friendly? Don't want to leave the Cervélo in a dodgy shed 😅",
    source: "Reddit",
    url: "https://reddit.com/r/melbournecycling/abc123",
    author: "u/velodreamer_au",
    date: "2025-02-17T09:23:00",
  },
  {
    id: 2,
    text: "Thinking of surprising my partner with a quiet getaway to Bright. Midweek so it's not packed. Anyone stayed somewhere nice on the river? Not the pub lol",
    source: "X (Twitter)",
    url: "https://x.com/user/status/456",
    author: "@brightescapes",
    date: "2025-02-17T11:45:00",
  },
  {
    id: 3,
    text: "Mt Buffalo climb Wednesday morning then recover somewhere decent. Murray to Mountains rail trail Thursday. Need a proper basecamp in Bright — any recs?",
    source: "Facebook",
    url: "https://facebook.com/groups/cycling/789",
    author: "Dave K.",
    date: "2025-02-16T16:12:00",
  },
  {
    id: 4,
    text: "Just booked flights to Melbourne — want to do a cycling trip through Bright and the High Country. Gravel + road. Probably Wed–Fri. Where should I stay that's actually set up for bikes?",
    source: "Reddit",
    url: "https://reddit.com/r/cycling/def456",
    author: "u/gravelgrinder_nz",
    date: "2025-02-16T08:30:00",
  },
  {
    id: 5,
    text: "Need a reset. Thinking Bright for a couple of nights next week — just the two of us, river walks, good wine, no kids. Where's premium but not pretentious?",
    source: "X (Twitter)",
    url: "https://x.com/user2/status/012",
    author: "@weekdayescape",
    date: "2025-02-15T20:18:00",
  },
];

const classifyPost = (post) => {
  const text = post.text.toLowerCase();
  const isCyclist =
    /bike|cycling|ride|road bike|gravel|cervélo|climb|rail trail|murray|buffalo/.test(text);
  const isCouple =
    /partner|couple|getaway|two of us|romantic|wine|reset|escape/.test(text);
  const isMidweek =
    /midweek|tuesday|wednesday|thursday|weekday|sun.?thu|mon.?fri|next week|wed.?fri/.test(text);
  const isWeekend = /weekend|saturday|sunday|fri.?sun/.test(text);

  let intentScore = 30;
  if (/bright/i.test(text)) intentScore += 25;
  if (/accommodation|stay|somewhere|book|basecamp/.test(text)) intentScore += 20;
  if (isMidweek) intentScore += 15;
  if (isCyclist || isCouple) intentScore += 10;
  intentScore = Math.min(intentScore, 98);

  const hooks = [];
  if (isCyclist) hooks.push("Cycling-focused traveller");
  if (/bike.?friendly|cervélo|shed|storage/.test(text)) hooks.push("Needs secure bike facilities");
  if (isMidweek) hooks.push("Midweek timing signal");
  if (/river|water|riverside/.test(text)) hooks.push("River/nature interest");
  if (/quiet|reset|recovery|switch off/.test(text)) hooks.push("Seeking quiet/recovery");
  if (/premium|nice|proper|decent/.test(text)) hooks.push("Quality-conscious");
  if (isCouple) hooks.push("Couples travel");
  if (/not the pub|alternative/.test(text)) hooks.push("Wants pub alternative");
  if (hooks.length === 0) hooks.push("General Bright interest");

  return {
    ...post,
    segment: isCyclist ? "Cyclist" : isCouple ? "Couple" : "Other",
    timing: isMidweek ? "Midweek" : isWeekend ? "Weekend" : "Unknown",
    intentScore,
    hooks,
    complianceFlag: /@\w+/.test(post.text) && post.source === "X (Twitter)",
  };
};

const EDM_TEMPLATES = {
  Cyclist: {
    subjects: [
      "Bright midweek rides + riverside reset",
      "Riding Bright? Make it a proper stay",
      "Your Bright basecamp (bike-friendly + on the river)",
    ],
    preheader: "A quiet riverside spot built for solo riders or couples.",
    body: `If you're planning a Bright ride (Mt Buffalo, Harrietville climbs, or the rail trail), midweek is the sweet spot: quieter roads, easier café stops, and proper recovery time.

The Rocks Bright is a riverside stay designed for singles or couples — with serious bike-friendly facilities so your road bike is looked after while you switch off. Roll in, reset by the water, and wake up ready to ride.

We've got midweek availability (Sun–Thu) coming up, and it's the easiest way to get the best of Bright without the weekend crowds.`,
    cta: "Check Midweek Availability",
    ps: "If you tell us your ride plan, we'll suggest the best start points.",
    offer: "Midweek rates available Sun–Thu",
  },
  Couple: {
    subjects: [
      "A midweek Bright escape on the river",
      "Bright, but without the crowds",
      "Your riverside tiny-home reset",
    ],
    preheader: "A calm, premium stay for one or two — right on the water.",
    body: `Bright midweek is a different world: quieter streets, easier dinner bookings, and long riverside mornings.

The Rocks Bright is a premium riverside base for singles or couples, with two stay options to suit how you travel. It's the kind of place you choose instead of "just staying at the pub" — more space to unwind, a better night's sleep, and the river right there.

If you've been thinking about a quick reset, we've got Sun–Thu availability and flexible stays.`,
    cta: "View Availability",
    ps: "Bring the bikes if you like — we're set up to be properly bike-friendly too.",
    offer: "Midweek specials available for stays Sun–Thu",
  },
  Other: {
    subjects: [
      "Midweek in Bright — the locals' secret",
      "A riverside escape, without the weekend rush",
      "Bright's best-kept midweek secret",
    ],
    preheader: "Premium riverside accommodation for one or two.",
    body: `There's a version of Bright most people never see — midweek, when the town breathes a little easier and the river is yours.

The Rocks Bright is a riverside stay built for singles or couples looking for something more considered than the usual. Two stay options, premium finishes, and a location right on the water.

We've got midweek availability coming up if you're thinking about a reset.`,
    cta: "Check Availability",
    ps: "Cyclists welcome — we've got proper bike-friendly facilities too.",
    offer: "Midweek rates available",
  },
};

// --- COMPONENTS ---

const SourceBadge = ({ source }) => {
  const colors = {
    Reddit: { bg: "#FF4500", text: "#fff" },
    "X (Twitter)": { bg: "#000", text: "#fff" },
    Facebook: { bg: "#1877F2", text: "#fff" },
    "Google Alert": { bg: "#34A853", text: "#fff" },
  };
  const c = colors[source] || { bg: "#666", text: "#fff" };
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        padding: "2px 8px",
        borderRadius: "4px",
        fontSize: "11px",
        fontWeight: 600,
        letterSpacing: "0.3px",
        textTransform: "uppercase",
      }}
    >
      {source}
    </span>
  );
};

const SegmentBadge = ({ segment }) => {
  const colors = {
    Cyclist: { bg: "#1a472a", text: "#6fcf97" },
    Couple: { bg: "#4a1942", text: "#e8a0d8" },
    Other: { bg: "#2d3748", text: "#a0aec0" },
  };
  const icons = { Cyclist: "🚴", Couple: "💑", Other: "📍" };
  const c = colors[segment];
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        padding: "3px 10px",
        borderRadius: "20px",
        fontSize: "12px",
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
      }}
    >
      {icons[segment]} {segment}
    </span>
  );
};

const TimingBadge = ({ timing }) => {
  const c =
    timing === "Midweek"
      ? { bg: "#1a3a1a", text: "#68d391", icon: "📅" }
      : timing === "Weekend"
        ? { bg: "#3a2a1a", text: "#f6ad55", icon: "🗓" }
        : { bg: "#2d3748", text: "#a0aec0", icon: "❓" };
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        padding: "3px 10px",
        borderRadius: "20px",
        fontSize: "12px",
        fontWeight: 600,
      }}
    >
      {c.icon} {timing}
    </span>
  );
};

const IntentBar = ({ score }) => {
  const color = score > 75 ? "#68d391" : score > 50 ? "#f6ad55" : "#fc8181";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <div
        style={{
          flex: 1,
          height: "6px",
          background: "#1a202c",
          borderRadius: "3px",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${score}%`,
            height: "100%",
            background: color,
            borderRadius: "3px",
            transition: "width 1s ease",
          }}
        />
      </div>
      <span style={{ fontSize: "13px", fontWeight: 700, color, minWidth: "32px" }}>
        {score}
      </span>
    </div>
  );
};

// --- MAIN APP ---
export default function RocksBrightAgent() {
  const [step, setStep] = useState(0); // 0=splash, 1=listening, 2=classified, 3=edm-preview, 4=approval, 5=sent
  const [posts, setPosts] = useState([]);
  const [classifiedPosts, setClassifiedPosts] = useState([]);
  const [selectedPost, setSelectedPost] = useState(null);
  const [edm, setEdm] = useState(null);
  const [approvalStatus, setApprovalStatus] = useState(null); // 'approved' | 'rejected' | null
  const [scanIndex, setScanIndex] = useState(0);
  const [agentLog, setAgentLog] = useState([]);
  const logRef = useRef(null);
  const [editingEdm, setEditingEdm] = useState(false);
  const [edmEdit, setEdmEdit] = useState("");
  const [selectedSubject, setSelectedSubject] = useState(0);
  const [sendSchedule, setSendSchedule] = useState("now");

  const addLog = (msg, type = "info") => {
    setAgentLog((prev) => [...prev, { msg, type, time: new Date().toLocaleTimeString() }]);
  };

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [agentLog]);

  // Step 1: Scanning animation
  useEffect(() => {
    if (step === 1) {
      addLog("🔍 Agent started — scanning social channels...", "system");
      const interval = setInterval(() => {
        setScanIndex((prev) => {
          if (prev >= MOCK_POSTS.length) {
            clearInterval(interval);
            setTimeout(() => {
              addLog(`✅ Scan complete — ${MOCK_POSTS.length} intent signals captured`, "success");
              setPosts(MOCK_POSTS);
              setStep(2);
            }, 600);
            return prev;
          }
          const post = MOCK_POSTS[prev];
          addLog(
            `📡 Signal detected on ${post.source}: "${post.text.slice(0, 60)}..."`,
            "capture"
          );
          setPosts((p) => [...p, post]);
          return prev + 1;
        });
      }, 900);
      return () => clearInterval(interval);
    }
  }, [step]);

  // Step 2: Classification
  useEffect(() => {
    if (step === 2 && classifiedPosts.length === 0) {
      addLog("🧠 Running AI classifier on captured signals...", "system");
      setTimeout(() => {
        const classified = MOCK_POSTS.map(classifyPost);
        setClassifiedPosts(classified);
        const cyclists = classified.filter((p) => p.segment === "Cyclist").length;
        const couples = classified.filter((p) => p.segment === "Couple").length;
        const midweek = classified.filter((p) => p.timing === "Midweek").length;
        addLog(
          `📊 Classification complete: ${cyclists} Cyclists, ${couples} Couples, ${midweek} Midweek signals`,
          "success"
        );
        addLog("⏳ Select a signal to generate targeted EDM...", "info");
      }, 1500);
    }
  }, [step]);

  // Generate EDM
  const generateEdm = (post) => {
    setSelectedPost(post);
    addLog(`✍️ Generating EDM for ${post.segment} segment (intent score: ${post.intentScore})...`, "system");
    setTimeout(() => {
      const template = EDM_TEMPLATES[post.segment];
      setEdm(template);
      setEdmEdit(template.body);
      addLog("📧 EDM draft ready — review and approve", "success");
      setStep(3);
    }, 1200);
  };

  const handleApprove = () => {
    addLog("✅ Campaign APPROVED — preparing to send...", "success");
    setApprovalStatus("approved");
    setStep(5);
    setTimeout(() => {
      const schedule =
        sendSchedule === "now"
          ? "immediately"
          : sendSchedule === "sunday"
            ? "Sunday 7:00 PM AEDT"
            : "Monday 7:30 AM AEDT";
      addLog(
        `🚀 Campaign sent to ${selectedPost.segment} segment via Mailchimp (${schedule})`,
        "success"
      );
      addLog(
        `📊 Audience: ${selectedPost.segment === "Cyclist" ? "847" : selectedPost.segment === "Couple" ? "1,203" : "2,050"} subscribers`,
        "info"
      );
      addLog("🔄 Agent returning to listening mode...", "system");
    }, 2000);
  };

  const handleReject = () => {
    addLog("❌ Campaign REJECTED — returning to signals", "warn");
    setApprovalStatus("rejected");
    setStep(2);
    setEdm(null);
    setSelectedPost(null);
  };

  const resetAll = () => {
    setStep(0);
    setPosts([]);
    setClassifiedPosts([]);
    setSelectedPost(null);
    setEdm(null);
    setApprovalStatus(null);
    setScanIndex(0);
    setAgentLog([]);
    setEditingEdm(false);
    setEdmEdit("");
    setSelectedSubject(0);
    setSendSchedule("now");
  };

  // --- STYLES ---
  const S = {
    app: {
      minHeight: "100vh",
      background: "#0a0f1a",
      color: "#e2e8f0",
      fontFamily: "'DM Sans', 'Helvetica Neue', sans-serif",
      display: "flex",
      flexDirection: "column",
    },
    header: {
      background: "linear-gradient(135deg, #0d1117 0%, #161b22 100%)",
      borderBottom: "1px solid #21262d",
      padding: "16px 24px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      position: "sticky",
      top: 0,
      zIndex: 100,
    },
    logo: {
      display: "flex",
      alignItems: "center",
      gap: "12px",
    },
    logoMark: {
      width: "36px",
      height: "36px",
      background: "linear-gradient(135deg, #68d391, #38a169)",
      borderRadius: "8px",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: "18px",
      fontWeight: 800,
      color: "#0a0f1a",
    },
    logoText: {
      fontSize: "16px",
      fontWeight: 700,
      color: "#e2e8f0",
      letterSpacing: "-0.3px",
    },
    logoSub: {
      fontSize: "11px",
      color: "#718096",
      fontWeight: 500,
    },
    main: {
      display: "flex",
      flex: 1,
      overflow: "hidden",
    },
    panel: {
      flex: 1,
      overflow: "auto",
      padding: "24px",
    },
    logPanel: {
      width: "340px",
      background: "#0d1117",
      borderLeft: "1px solid #21262d",
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
    },
    logHeader: {
      padding: "16px",
      borderBottom: "1px solid #21262d",
      fontSize: "13px",
      fontWeight: 700,
      color: "#a0aec0",
      textTransform: "uppercase",
      letterSpacing: "1px",
    },
    logBody: {
      flex: 1,
      overflow: "auto",
      padding: "12px",
    },
    logEntry: (type) => ({
      padding: "8px 10px",
      marginBottom: "4px",
      borderRadius: "6px",
      fontSize: "12px",
      lineHeight: 1.5,
      color:
        type === "success"
          ? "#68d391"
          : type === "warn"
            ? "#f6ad55"
            : type === "system"
              ? "#63b3ed"
              : type === "capture"
                ? "#b794f4"
                : "#a0aec0",
      background:
        type === "success"
          ? "#68d39108"
          : type === "system"
            ? "#63b3ed08"
            : type === "capture"
              ? "#b794f408"
              : "transparent",
    }),
    card: {
      background: "#161b22",
      border: "1px solid #21262d",
      borderRadius: "12px",
      padding: "20px",
      marginBottom: "12px",
      cursor: "pointer",
      transition: "all 0.2s ease",
    },
    btn: (variant = "primary") => ({
      padding: variant === "sm" ? "6px 14px" : "12px 24px",
      borderRadius: "8px",
      border: "none",
      fontSize: variant === "sm" ? "12px" : "14px",
      fontWeight: 600,
      cursor: "pointer",
      transition: "all 0.15s ease",
      ...(variant === "primary"
        ? { background: "#38a169", color: "#fff" }
        : variant === "danger"
          ? { background: "#e53e3e", color: "#fff" }
          : variant === "ghost"
            ? { background: "transparent", color: "#a0aec0", border: "1px solid #21262d" }
            : { background: "#2d3748", color: "#e2e8f0" }),
    }),
    edmBox: {
      background: "#fff",
      color: "#1a202c",
      borderRadius: "12px",
      padding: "32px",
      maxWidth: "600px",
      margin: "0 auto",
      fontFamily: "'Georgia', serif",
      lineHeight: 1.7,
    },
    stepIndicator: {
      display: "flex",
      gap: "4px",
      alignItems: "center",
    },
    stepDot: (active, complete) => ({
      width: active ? "24px" : "8px",
      height: "8px",
      borderRadius: "4px",
      background: complete ? "#38a169" : active ? "#68d391" : "#2d3748",
      transition: "all 0.3s ease",
    }),
  };

  const stepLabels = ["Start", "Listen", "Classify", "Draft EDM", "Approve", "Send"];
  const currentStepIndex = step === 0 ? 0 : step === 1 ? 1 : step === 2 ? 2 : step === 3 || step === 4 ? 3 : 5;

  // --- SPLASH ---
  if (step === 0) {
    return (
      <div style={S.app}>
        <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: "40px",
            padding: "40px",
            textAlign: "center",
            background: "radial-gradient(ellipse at 50% 30%, #0d2818 0%, #0a0f1a 60%)",
          }}
        >
          <div>
            <div
              style={{
                width: "80px",
                height: "80px",
                background: "linear-gradient(135deg, #68d391, #38a169)",
                borderRadius: "20px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "36px",
                fontWeight: 800,
                color: "#0a0f1a",
                margin: "0 auto 24px",
                boxShadow: "0 0 60px #38a16940",
              }}
            >
              TR
            </div>
            <h1
              style={{
                fontSize: "42px",
                fontWeight: 800,
                color: "#fff",
                letterSpacing: "-1px",
                margin: 0,
                lineHeight: 1.1,
              }}
            >
              The Rocks Bright
            </h1>
            <p
              style={{
                fontSize: "18px",
                color: "#68d391",
                margin: "8px 0 0",
                fontWeight: 600,
              }}
            >
              Agentic EDM Automation
            </p>
            <p
              style={{
                fontSize: "14px",
                color: "#718096",
                maxWidth: "500px",
                margin: "16px auto 0",
                lineHeight: 1.6,
              }}
            >
              Listen to social intent signals → AI classifies & drafts targeted
              EDMs → You approve → Campaign sends to your existing subscriber
              list. Fully compliant, zero spam.
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: "16px",
              maxWidth: "700px",
              width: "100%",
            }}
          >
            {[
              { icon: "📡", label: "Listen", desc: "Social signals" },
              { icon: "🧠", label: "Classify", desc: "AI segmentation" },
              { icon: "✍️", label: "Draft", desc: "Generate EDM" },
              { icon: "🚀", label: "Send", desc: "Your approval" },
            ].map((s, i) => (
              <div
                key={i}
                style={{
                  background: "#161b22",
                  border: "1px solid #21262d",
                  borderRadius: "12px",
                  padding: "20px 16px",
                  textAlign: "center",
                }}
              >
                <div style={{ fontSize: "28px", marginBottom: "8px" }}>{s.icon}</div>
                <div style={{ fontSize: "14px", fontWeight: 700, color: "#e2e8f0" }}>
                  {s.label}
                </div>
                <div style={{ fontSize: "12px", color: "#718096", marginTop: "4px" }}>
                  {s.desc}
                </div>
              </div>
            ))}
          </div>

          <button
            onClick={() => setStep(1)}
            style={{
              ...S.btn("primary"),
              padding: "16px 48px",
              fontSize: "16px",
              borderRadius: "12px",
              boxShadow: "0 0 30px #38a16930",
            }}
          >
            ▶ Start Agent
          </button>

          <div style={{ fontSize: "11px", color: "#4a5568", maxWidth: "500px" }}>
            ⚖️ Compliance: This agent monitors public posts for market signals only. EDMs are sent
            exclusively to opted-in subscribers. No scraping of personal data.
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={S.app}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />

      {/* HEADER */}
      <div style={S.header}>
        <div style={S.logo}>
          <div style={S.logoMark}>TR</div>
          <div>
            <div style={S.logoText}>The Rocks Bright Agent</div>
            <div style={S.logoSub}>Social Listening → EDM Automation</div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <div style={S.stepIndicator}>
            {stepLabels.map((label, i) => (
              <div
                key={i}
                title={label}
                style={S.stepDot(i === currentStepIndex, i < currentStepIndex)}
              />
            ))}
          </div>
          <span
            style={{
              fontSize: "12px",
              color: "#68d391",
              fontWeight: 600,
              fontFamily: "'DM Mono', monospace",
              background: "#68d39115",
              padding: "4px 10px",
              borderRadius: "6px",
            }}
          >
            ● LIVE
          </span>
          <button onClick={resetAll} style={S.btn("ghost")}>
            Reset
          </button>
        </div>
      </div>

      <div style={S.main}>
        {/* MAIN PANEL */}
        <div style={S.panel}>
          {/* Step 1–2: Signal Feed */}
          {(step === 1 || step === 2) && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "20px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>
                    {step === 1 ? "Scanning Social Channels..." : "Intent Signals Classified"}
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#718096" }}>
                    {step === 1
                      ? "Monitoring Reddit, X, Facebook for Bright + cycling/travel intent"
                      : `${classifiedPosts.length} signals captured — click to generate EDM`}
                  </p>
                </div>
                {step === 2 && (
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      background: "#161b22",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "1px solid #21262d",
                    }}
                  >
                    <span style={{ fontSize: "12px", color: "#68d391" }}>
                      🚴 {classifiedPosts.filter((p) => p.segment === "Cyclist").length}
                    </span>
                    <span style={{ fontSize: "12px", color: "#e8a0d8" }}>
                      💑 {classifiedPosts.filter((p) => p.segment === "Couple").length}
                    </span>
                    <span style={{ fontSize: "12px", color: "#a0aec0" }}>
                      📍 {classifiedPosts.filter((p) => p.segment === "Other").length}
                    </span>
                  </div>
                )}
              </div>

              {(step === 2 ? classifiedPosts : posts).map((post, i) => (
                <div
                  key={post.id}
                  style={{
                    ...S.card,
                    cursor: step === 2 ? "pointer" : "default",
                    opacity: step === 1 && i === posts.length - 1 ? 0.7 : 1,
                    borderColor:
                      selectedPost?.id === post.id ? "#38a169" : "#21262d",
                  }}
                  onClick={() => step === 2 && generateEdm(post)}
                  onMouseEnter={(e) => {
                    if (step === 2) e.currentTarget.style.borderColor = "#38a169";
                  }}
                  onMouseLeave={(e) => {
                    if (step === 2 && selectedPost?.id !== post.id)
                      e.currentTarget.style.borderColor = "#21262d";
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: "12px",
                    }}
                  >
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <SourceBadge source={post.source} />
                      <span style={{ fontSize: "12px", color: "#718096" }}>
                        {post.author}
                      </span>
                    </div>
                    <span
                      style={{
                        fontSize: "11px",
                        color: "#4a5568",
                        fontFamily: "'DM Mono', monospace",
                      }}
                    >
                      {new Date(post.date).toLocaleDateString("en-AU", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <p
                    style={{
                      margin: "0 0 12px",
                      fontSize: "14px",
                      lineHeight: 1.6,
                      color: "#cbd5e0",
                    }}
                  >
                    "{post.text}"
                  </p>

                  {step === 2 && post.segment && (
                    <div>
                      <div
                        style={{
                          display: "flex",
                          gap: "8px",
                          alignItems: "center",
                          marginBottom: "10px",
                          flexWrap: "wrap",
                        }}
                      >
                        <SegmentBadge segment={post.segment} />
                        <TimingBadge timing={post.timing} />
                        {post.complianceFlag && (
                          <span
                            style={{
                              background: "#e53e3e20",
                              color: "#fc8181",
                              padding: "3px 10px",
                              borderRadius: "20px",
                              fontSize: "11px",
                              fontWeight: 600,
                            }}
                          >
                            ⚠ Compliance flag
                          </span>
                        )}
                      </div>
                      <div style={{ marginBottom: "10px" }}>
                        <div
                          style={{
                            fontSize: "11px",
                            color: "#718096",
                            marginBottom: "4px",
                            fontWeight: 600,
                          }}
                        >
                          INTENT SCORE
                        </div>
                        <IntentBar score={post.intentScore} />
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                        {post.hooks.map((h, j) => (
                          <span
                            key={j}
                            style={{
                              background: "#2d3748",
                              color: "#a0aec0",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              fontSize: "11px",
                            }}
                          >
                            {h}
                          </span>
                        ))}
                      </div>
                      <div style={{ marginTop: "12px", textAlign: "right" }}>
                        <button
                          style={{
                            ...S.btn("primary"),
                            padding: "8px 16px",
                            fontSize: "12px",
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            generateEdm(post);
                          }}
                        >
                          Generate EDM →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Step 3: EDM Preview + Approval */}
          {(step === 3 || step === 4) && edm && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "20px",
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>
                    EDM Draft — {selectedPost.segment} Segment
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#718096" }}>
                    Triggered by{" "}
                    {selectedPost.source} signal (intent: {selectedPost.intentScore}/100)
                  </p>
                </div>
                <button onClick={() => { setStep(2); setEdm(null); setSelectedPost(null); }} style={S.btn("ghost")}>
                  ← Back to Signals
                </button>
              </div>

              {/* Subject line selector */}
              <div
                style={{
                  background: "#161b22",
                  border: "1px solid #21262d",
                  borderRadius: "12px",
                  padding: "16px",
                  marginBottom: "16px",
                }}
              >
                <div style={{ fontSize: "11px", color: "#718096", fontWeight: 700, marginBottom: "8px", textTransform: "uppercase", letterSpacing: "1px" }}>
                  Subject Lines (click to select)
                </div>
                {edm.subjects.map((subj, i) => (
                  <div
                    key={i}
                    onClick={() => setSelectedSubject(i)}
                    style={{
                      padding: "10px 14px",
                      borderRadius: "8px",
                      marginBottom: "4px",
                      cursor: "pointer",
                      background: selectedSubject === i ? "#38a16920" : "transparent",
                      border: selectedSubject === i ? "1px solid #38a169" : "1px solid transparent",
                      color: selectedSubject === i ? "#68d391" : "#a0aec0",
                      fontSize: "14px",
                      fontWeight: selectedSubject === i ? 600 : 400,
                      transition: "all 0.15s ease",
                    }}
                  >
                    {selectedSubject === i ? "✓ " : "○ "}{subj}
                  </div>
                ))}
              </div>

              {/* EDM Preview */}
              <div style={S.edmBox}>
                <div style={{ textAlign: "center", marginBottom: "24px" }}>
                  <div
                    style={{
                      display: "inline-block",
                      background: "#38a169",
                      color: "#fff",
                      padding: "8px 20px",
                      borderRadius: "6px",
                      fontFamily: "'DM Sans', sans-serif",
                      fontWeight: 700,
                      fontSize: "14px",
                      letterSpacing: "1px",
                    }}
                  >
                    THE ROCKS BRIGHT
                  </div>
                </div>

                <div
                  style={{
                    color: "#718096",
                    fontSize: "12px",
                    fontFamily: "'DM Sans', sans-serif",
                    marginBottom: "16px",
                  }}
                >
                  {edm.preheader}
                </div>

                {editingEdm ? (
                  <div>
                    <textarea
                      value={edmEdit}
                      onChange={(e) => setEdmEdit(e.target.value)}
                      style={{
                        width: "100%",
                        minHeight: "200px",
                        border: "2px solid #38a169",
                        borderRadius: "8px",
                        padding: "12px",
                        fontSize: "15px",
                        lineHeight: 1.7,
                        fontFamily: "'Georgia', serif",
                        resize: "vertical",
                        outline: "none",
                      }}
                    />
                    <div style={{ display: "flex", gap: "8px", marginTop: "8px" }}>
                      <button
                        onClick={() => setEditingEdm(false)}
                        style={{
                          ...S.btn("primary"),
                          background: "#38a169",
                          color: "#fff",
                          fontFamily: "'DM Sans', sans-serif",
                        }}
                      >
                        Save Edit
                      </button>
                      <button
                        onClick={() => { setEdmEdit(edm.body); setEditingEdm(false); }}
                        style={{
                          ...S.btn("ghost"),
                          color: "#718096",
                          fontFamily: "'DM Sans', sans-serif",
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {(editingEdm ? edmEdit : edm.body).split("\n\n").map((para, i) => (
                      <p key={i} style={{ marginBottom: "16px", fontSize: "15px" }}>
                        {para}
                      </p>
                    ))}

                    {edm.offer && (
                      <div
                        style={{
                          background: "#f7fafc",
                          border: "1px dashed #cbd5e0",
                          borderRadius: "8px",
                          padding: "12px 16px",
                          textAlign: "center",
                          marginBottom: "20px",
                          color: "#2d3748",
                          fontSize: "14px",
                          fontFamily: "'DM Sans', sans-serif",
                          fontWeight: 600,
                        }}
                      >
                        {edm.offer}
                      </div>
                    )}

                    <div style={{ textAlign: "center", margin: "24px 0" }}>
                      <div
                        style={{
                          display: "inline-block",
                          background: "#38a169",
                          color: "#fff",
                          padding: "14px 32px",
                          borderRadius: "8px",
                          fontFamily: "'DM Sans', sans-serif",
                          fontWeight: 700,
                          fontSize: "15px",
                          cursor: "default",
                        }}
                      >
                        {edm.cta}
                      </div>
                    </div>

                    <p
                      style={{
                        fontSize: "13px",
                        color: "#718096",
                        fontStyle: "italic",
                        borderTop: "1px solid #e2e8f0",
                        paddingTop: "16px",
                      }}
                    >
                      P.S. {edm.ps}
                    </p>

                    <button
                      onClick={() => setEditingEdm(true)}
                      style={{
                        background: "none",
                        border: "1px solid #cbd5e0",
                        borderRadius: "6px",
                        padding: "6px 14px",
                        fontSize: "12px",
                        color: "#718096",
                        cursor: "pointer",
                        fontFamily: "'DM Sans', sans-serif",
                        marginTop: "8px",
                      }}
                    >
                      ✏️ Edit Body
                    </button>
                  </div>
                )}
              </div>

              {/* Send Schedule + Approval */}
              <div
                style={{
                  background: "#161b22",
                  border: "1px solid #21262d",
                  borderRadius: "12px",
                  padding: "20px",
                  marginTop: "16px",
                }}
              >
                <div style={{ fontSize: "11px", color: "#718096", fontWeight: 700, marginBottom: "12px", textTransform: "uppercase", letterSpacing: "1px" }}>
                  Send Schedule
                </div>
                <div style={{ display: "flex", gap: "8px", marginBottom: "20px", flexWrap: "wrap" }}>
                  {[
                    { value: "now", label: "Send Now" },
                    { value: "sunday", label: "Sunday 7 PM" },
                    { value: "monday", label: "Monday 7:30 AM" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => setSendSchedule(opt.value)}
                      style={{
                        padding: "8px 16px",
                        borderRadius: "8px",
                        border: sendSchedule === opt.value ? "2px solid #38a169" : "1px solid #21262d",
                        background: sendSchedule === opt.value ? "#38a16920" : "#0d1117",
                        color: sendSchedule === opt.value ? "#68d391" : "#a0aec0",
                        fontSize: "13px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div style={{ display: "flex", gap: "8px", marginBottom: "12px" }}>
                  <div style={{ flex: 1, background: "#0d1117", borderRadius: "8px", padding: "12px", border: "1px solid #21262d" }}>
                    <div style={{ fontSize: "11px", color: "#718096", marginBottom: "4px" }}>SEGMENT</div>
                    <div style={{ fontSize: "14px", fontWeight: 700 }}>{selectedPost.segment}</div>
                  </div>
                  <div style={{ flex: 1, background: "#0d1117", borderRadius: "8px", padding: "12px", border: "1px solid #21262d" }}>
                    <div style={{ fontSize: "11px", color: "#718096", marginBottom: "4px" }}>AUDIENCE SIZE</div>
                    <div style={{ fontSize: "14px", fontWeight: 700 }}>
                      {selectedPost.segment === "Cyclist" ? "847" : selectedPost.segment === "Couple" ? "1,203" : "2,050"}
                    </div>
                  </div>
                  <div style={{ flex: 1, background: "#0d1117", borderRadius: "8px", padding: "12px", border: "1px solid #21262d" }}>
                    <div style={{ fontSize: "11px", color: "#718096", marginBottom: "4px" }}>SUBJECT</div>
                    <div style={{ fontSize: "13px", fontWeight: 600, color: "#68d391" }}>{edm.subjects[selectedSubject]}</div>
                  </div>
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: "12px",
                    justifyContent: "flex-end",
                  }}
                >
                  <button onClick={handleReject} style={S.btn("danger")}>
                    ✕ Reject
                  </button>
                  <button
                    onClick={handleApprove}
                    style={{
                      ...S.btn("primary"),
                      boxShadow: "0 0 20px #38a16930",
                      padding: "12px 32px",
                    }}
                  >
                    ✓ Approve & Send
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Sent confirmation */}
          {step === 5 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                minHeight: "60vh",
                textAlign: "center",
                gap: "24px",
              }}
            >
              <div
                style={{
                  width: "80px",
                  height: "80px",
                  background: "#38a169",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "40px",
                  boxShadow: "0 0 60px #38a16940",
                  animation: "pulse 2s ease infinite",
                }}
              >
                ✓
              </div>
              <style>{`@keyframes pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.05); } }`}</style>
              <h2 style={{ fontSize: "28px", fontWeight: 800, margin: 0 }}>
                Campaign Sent
              </h2>
              <p style={{ color: "#718096", maxWidth: "400px", lineHeight: 1.6 }}>
                EDM sent to the <strong style={{ color: "#68d391" }}>{selectedPost?.segment}</strong>{" "}
                segment ({selectedPost?.segment === "Cyclist" ? "847" : selectedPost?.segment === "Couple" ? "1,203" : "2,050"} subscribers).
                The agent will continue listening for new signals.
              </p>

              <div
                style={{
                  background: "#161b22",
                  border: "1px solid #21262d",
                  borderRadius: "12px",
                  padding: "20px",
                  width: "100%",
                  maxWidth: "500px",
                  textAlign: "left",
                }}
              >
                <div style={{ fontSize: "11px", color: "#718096", fontWeight: 700, textTransform: "uppercase", letterSpacing: "1px", marginBottom: "12px" }}>
                  Campaign Summary
                </div>
                {[
                  ["Subject", edm?.subjects[selectedSubject]],
                  ["Segment", selectedPost?.segment],
                  ["Audience", selectedPost?.segment === "Cyclist" ? "847" : selectedPost?.segment === "Couple" ? "1,203" : "2,050"],
                  ["Schedule", sendSchedule === "now" ? "Sent immediately" : sendSchedule === "sunday" ? "Sunday 7:00 PM AEDT" : "Monday 7:30 AM AEDT"],
                  ["Trigger", `${selectedPost?.source} — intent score ${selectedPost?.intentScore}`],
                ].map(([k, v], i) => (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      padding: "8px 0",
                      borderBottom: i < 4 ? "1px solid #21262d" : "none",
                      fontSize: "13px",
                    }}
                  >
                    <span style={{ color: "#718096" }}>{k}</span>
                    <span style={{ color: "#e2e8f0", fontWeight: 600 }}>{v}</span>
                  </div>
                ))}
              </div>

              <div style={{ display: "flex", gap: "12px" }}>
                <button onClick={() => { setStep(2); setEdm(null); setSelectedPost(null); }} style={S.btn("ghost")}>
                  ← View More Signals
                </button>
                <button onClick={resetAll} style={S.btn("primary")}>
                  Restart Agent
                </button>
              </div>
            </div>
          )}
        </div>

        {/* LOG PANEL */}
        <div style={S.logPanel}>
          <div style={S.logHeader}>Agent Activity Log</div>
          <div style={S.logBody} ref={logRef}>
            {agentLog.length === 0 && (
              <div style={{ color: "#4a5568", fontSize: "12px", padding: "12px" }}>
                Waiting for agent to start...
              </div>
            )}
            {agentLog.map((entry, i) => (
              <div key={i} style={S.logEntry(entry.type)}>
                <span
                  style={{
                    fontFamily: "'DM Mono', monospace",
                    marginRight: "8px",
                    opacity: 0.5,
                    fontSize: "10px",
                  }}
                >
                  {entry.time}
                </span>
                {entry.msg}
              </div>
            ))}
          </div>

          {/* Keywords being monitored */}
          <div
            style={{
              borderTop: "1px solid #21262d",
              padding: "12px",
            }}
          >
            <div
              style={{
                fontSize: "10px",
                color: "#4a5568",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "1px",
                marginBottom: "8px",
              }}
            >
              Monitoring Keywords
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
              {[
                "Bright VIC",
                "cycling",
                "road bike",
                "gravel",
                "Murray to Mountains",
                "Harrietville",
                "Mt Buffalo",
                "midweek",
                "Buckland Valley",
              ].map((kw, i) => (
                <span
                  key={i}
                  style={{
                    background: "#1a202c",
                    color: "#718096",
                    padding: "2px 6px",
                    borderRadius: "3px",
                    fontSize: "10px",
                    fontFamily: "'DM Mono', monospace",
                  }}
                >
                  {kw}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
