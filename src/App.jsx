import React, { useState, useEffect, useRef, useMemo } from "react";

// ============================================================
// FretForge — Guitar Mastery Studio
// Beginner → Expert: Theory · Practical · Sight-reading · Songwriting
// Connects to your PC mic/audio interface to record & monitor progress
// ============================================================

const C = {
  bg: "#0d0b08",
  panel: "#171310",
  panel2: "#211b15",
  ink: "#f4ecd8",
  dim: "#a99878",
  brass: "#c8973f",
  brassHi: "#e8b85a",
  ember: "#d4582b",
  green: "#7fa650",
  line: "#3a2f24",
};

const FONT_DISPLAY = "'Cormorant Garamond', Georgia, serif";
const FONT_BODY = "'Outfit', system-ui, sans-serif";

// ---------- Music data ----------
// ---------- Persistent storage (works in any browser) ----------
// Uses the Claude artifact store if present, else falls back to
// IndexedDB so progress persists when run standalone on your PC.
const store = (() => {
  if (typeof window !== "undefined" && window.storage) return window.storage;

  const DB = "fretforge", STORE = "kv";
  const open = () =>
    new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });

  return {
    async get(key) {
      try {
        const db = await open();
        return await new Promise((res, rej) => {
          const tx = db.transaction(STORE, "readonly").objectStore(STORE).get(key);
          tx.onsuccess = () =>
            res(tx.result == null ? null : { key, value: tx.result });
          tx.onerror = () => rej(tx.error);
        });
      } catch (e) {
        return null;
      }
    },
    async set(key, value) {
      try {
        const db = await open();
        return await new Promise((res, rej) => {
          const tx = db.transaction(STORE, "readwrite").objectStore(STORE).put(value, key);
          tx.onsuccess = () => res({ key, value });
          tx.onerror = () => rej(tx.error);
        });
      } catch (e) {
        return null;
      }
    },
  };
})();

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const STD_TUNING = ["E", "A", "D", "G", "B", "E"]; // low->high
const OPEN_MIDI = [40, 45, 50, 55, 59, 64]; // E2..E4

// Key signatures: name -> {root pc, sf:[pitch-classes that are sharp/flat], acc}
const KEYS = [
  { name: "C", root: 0, acc: "", sf: [] },
  { name: "G", root: 7, acc: "#", sf: [6] }, // F#
  { name: "D", root: 2, acc: "#", sf: [6, 1] }, // F# C#
  { name: "A", root: 9, acc: "#", sf: [6, 1, 8] }, // F# C# G#
  { name: "F", root: 5, acc: "b", sf: [10] }, // Bb
  { name: "Bb", root: 10, acc: "b", sf: [10, 3] }, // Bb Eb
  { name: "Eb", root: 3, acc: "b", sf: [10, 3, 8] }, // Bb Eb Ab
];

const SCALES = {
  "Major (Ionian)": [0, 2, 4, 5, 7, 9, 11],
  "Natural Minor (Aeolian)": [0, 2, 3, 5, 7, 8, 10],
  "Major Pentatonic": [0, 2, 4, 7, 9],
  "Minor Pentatonic": [0, 3, 5, 7, 10],
  "Blues": [0, 3, 5, 6, 7, 10],
  "Dorian": [0, 2, 3, 5, 7, 9, 10],
  "Mixolydian": [0, 2, 4, 5, 7, 9, 10],
  "Harmonic Minor": [0, 2, 3, 5, 7, 8, 11],
};

const CHORDS = {
  Major: [0, 4, 7],
  Minor: [0, 3, 7],
  "Dominant 7": [0, 4, 7, 10],
  "Major 7": [0, 4, 7, 11],
  "Minor 7": [0, 3, 7, 10],
  Diminished: [0, 3, 6],
  Augmented: [0, 4, 8],
  Sus2: [0, 2, 7],
  Sus4: [0, 5, 7],
};

// Open chord shapes: per string fret (null = muted, 0 = open)
const OPEN_SHAPES = {
  C: [null, 3, 2, 0, 1, 0],
  G: [3, 2, 0, 0, 0, 3],
  D: [null, null, 0, 2, 3, 2],
  A: [null, 0, 2, 2, 2, 0],
  E: [0, 2, 2, 1, 0, 0],
  Am: [null, 0, 2, 2, 1, 0],
  Em: [0, 2, 2, 0, 0, 0],
  Dm: [null, null, 0, 2, 3, 1],
  F: [1, 3, 3, 2, 1, 1],
};

// ---------- Curriculum ----------
const CURRICULUM = [
  {
    tier: "Beginner",
    color: C.green,
    modules: [
      { id: "b1", t: "Parts of the Guitar & Posture", k: "theory", min: 15 },
      { id: "b2", t: "Tuning by Ear & Tuner", k: "practical", min: 20 },
      { id: "b3", t: "First Open Chords: Em, C, G, D", k: "practical", min: 40 },
      { id: "b4", t: "Reading the Staff & Note Names", k: "sightread", min: 30 },
      { id: "b5", t: "Basic Strumming Patterns", k: "practical", min: 35 },
      { id: "b6", t: "Rhythm: Quarter & Eighth Notes", k: "theory", min: 25 },
    ],
  },
  {
    tier: "Intermediate",
    color: C.brass,
    modules: [
      { id: "i1", t: "The Major Scale & Intervals", k: "theory", min: 45 },
      { id: "i2", t: "Barre Chords (F, B shapes)", k: "practical", min: 60 },
      { id: "i3", t: "CAGED System", k: "theory", min: 50 },
      { id: "i4", t: "Sight-Reading in 1st Position", k: "sightread", min: 40 },
      { id: "i5", t: "Pentatonic Soloing", k: "practical", min: 55 },
      { id: "i6", t: "Chord Progressions & the Number System", k: "songwrite", min: 45 },
    ],
  },
  {
    tier: "Advanced",
    color: C.ember,
    modules: [
      { id: "a1", t: "Modes of the Major Scale", k: "theory", min: 70 },
      { id: "a2", t: "Extended & Altered Chords", k: "theory", min: 60 },
      { id: "a3", t: "Sight-Reading: Position Shifts & Key Sigs", k: "sightread", min: 65 },
      { id: "a4", t: "Arpeggio Sweeping", k: "practical", min: 80 },
      { id: "a5", t: "Songwriting: Melody over Changes", k: "songwrite", min: 70 },
      { id: "a6", t: "Reharmonization Techniques", k: "songwrite", min: 75 },
    ],
  },
  {
    tier: "Expert",
    color: C.brassHi,
    modules: [
      { id: "e1", t: "Negative Harmony & Voice Leading", k: "theory", min: 90 },
      { id: "e2", t: "Polyrhythms & Odd Meters", k: "practical", min: 90 },
      { id: "e3", t: "Prima Vista: Pro Sight-Reading", k: "sightread", min: 100 },
      { id: "e4", t: "Composing a Full Arrangement", k: "songwrite", min: 120 },
      { id: "e5", t: "Improvisation: Outside Playing", k: "practical", min: 95 },
    ],
  },
];

const KIND_LABEL = {
  theory: "Theory",
  practical: "Practical",
  sightread: "Sight-Reading",
  songwrite: "Songwriting",
};
const KIND_COLOR = {
  theory: C.brass,
  practical: C.green,
  sightread: C.ember,
  songwrite: C.brassHi,
};

// ============================================================
// Responsive hook — tracks whether the viewport is mobile-sized.
// Components re-render on resize so they can adapt their layout.
// ============================================================
const MOBILE_BREAKPOINT = 720;
function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(
    typeof window !== "undefined" ? window.innerWidth < MOBILE_BREAKPOINT : false
  );
  React.useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return isMobile;
}

// ============================================================
function App() {
  const [tab, setTab] = useState("home");
  const [progress, setProgress] = useState({});
  const [sessions, setSessions] = useState([]);
  const [dojoStats, setDojoStats] = useState({});

  // hydrate
  useEffect(() => {
    (async () => {
      try {
        const p = await store.get("progress");
        if (p) setProgress(JSON.parse(p.value));
      } catch (e) {}
      try {
        const s = await store.get("sessions");
        if (s) setSessions(JSON.parse(s.value));
      } catch (e) {}
      try {
        const d = await store.get("dojoStats");
        if (d) setDojoStats(JSON.parse(d.value));
      } catch (e) {}
    })();
  }, []);

  const save = async (key, val) => {
    try {
      await store.set(key, JSON.stringify(val));
    } catch (e) {}
  };

  const toggleDone = (id) => {
    const next = { ...progress, [id]: !progress[id] };
    setProgress(next);
    save("progress", next);
  };

  const addSession = (s) => {
    const next = [s, ...sessions].slice(0, 100);
    setSessions(next);
    save("sessions", next);
  };

  const recordDojo = (posN, mode, accuracy, score, minutes) => {
    const k = `${posN}:${mode}`;
    const prev = dojoStats[k] || { best: 0, runs: 0, bestAcc: 0 };
    const next = {
      ...dojoStats,
      [k]: {
        best: Math.max(prev.best, score),
        bestAcc: Math.max(prev.bestAcc, accuracy),
        runs: prev.runs + 1,
        last: Date.now(),
      },
    };
    setDojoStats(next);
    save("dojoStats", next);
    if (minutes)
      addSession({ label: `Reading Dojo · ${mode}`, minutes, at: Date.now() });
  };

  const totalModules = CURRICULUM.reduce((a, t) => a + t.modules.length, 0);
  const doneCount = Object.values(progress).filter(Boolean).length;

  return (
    <div style={S.root}>
      <style>{CSS}</style>
      <Grain />
      <Header tab={tab} setTab={setTab} done={doneCount} total={totalModules} />

      <main style={S.main}>
        {tab === "home" && (
          <Home
            progress={progress}
            sessions={sessions}
            done={doneCount}
            total={totalModules}
            setTab={setTab}
          />
        )}
        {tab === "path" && (
          <Path progress={progress} toggleDone={toggleDone} />
        )}
        {tab === "fretboard" && <Fretboard />}
        {tab === "chords" && <ChordLab />}
        {tab === "songbook" && (
          <Songbook stats={dojoStats} recordDojo={recordDojo} />
        )}
      </main>

      <footer style={S.footer}>
        FretForge · a complete practice studio · data saved locally to your account
      </footer>
    </div>
  );
}

// ---------- Header ----------
function Header({ tab, setTab, done, total }) {
  const isMobile = useIsMobile();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const tabs = [
    ["home", "Studio"],
    ["path", "Learning Path"],
    ["fretboard", "Fretboard"],
    ["chords", "Chord Lab"],
    ["songbook", "🧭 Music Journey"],
  ];
  if (isMobile) {
    return (
      <>
        <header style={{ ...S.header, padding: "10px 14px", flexWrap: "nowrap", gap: 10 }}>
          <div style={{ ...S.brandWrap, gap: 8, flex: 1, minWidth: 0 }}>
            <Emblem />
            <div style={{ minWidth: 0 }}>
              <div style={{ ...S.brand, fontSize: 18 }}>FretForge</div>
              <div style={{ ...S.tagline, fontSize: 9 }}>{done}/{total} mastered</div>
            </div>
          </div>
          <button onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Menu"
            style={{
              background: menuOpen ? C.brass : "transparent",
              color: menuOpen ? C.bg : C.brassHi,
              border: `1px solid ${C.line}`, borderRadius: 8,
              padding: "8px 12px", fontSize: 22, cursor: "pointer",
              lineHeight: 1, fontWeight: 600,
            }}>
            {menuOpen ? "✕" : "☰"}
          </button>
        </header>
        {menuOpen && (
          <nav style={{
            position: "fixed", top: 64, left: 0, right: 0, zIndex: 100,
            background: C.panel, borderBottom: `1px solid ${C.line}`,
            padding: "12px 14px", display: "flex", flexDirection: "column", gap: 4,
            boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
          }}>
            {tabs.map(([id, label]) => (
              <button
                key={id}
                onClick={() => { setTab(id); setMenuOpen(false); }}
                style={{
                  background: tab === id ? C.brass : "transparent",
                  color: tab === id ? C.bg : C.ink,
                  border: "none", borderRadius: 8,
                  padding: "14px 16px", fontSize: 16, textAlign: "left",
                  cursor: "pointer", fontFamily: FONT_BODY,
                  fontWeight: tab === id ? 600 : 500,
                }}>
                {label}
              </button>
            ))}
          </nav>
        )}
      </>
    );
  }
  // Desktop layout
  return (
    <header style={S.header}>
      <div style={S.brandWrap}>
        <Emblem />
        <div>
          <div style={S.brand}>FretForge</div>
          <div style={S.tagline}>Guitar Mastery Studio</div>
        </div>
      </div>
      <nav style={S.nav}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="nav-btn"
            style={{
              ...S.navBtn,
              color: tab === id ? C.bg : C.dim,
              background: tab === id ? C.brass : "transparent",
              fontWeight: tab === id ? 600 : 500,
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <div style={S.headerStat}>
        <span style={{ color: C.brassHi, fontWeight: 600 }}>{done}</span>
        <span style={{ color: C.dim }}>/{total} mastered</span>
      </div>
    </header>
  );
}

function Emblem() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden>
      <circle cx="20" cy="20" r="18" fill="none" stroke={C.brass} strokeWidth="1.5" />
      <circle cx="20" cy="24" r="7" fill="none" stroke={C.brassHi} strokeWidth="1.5" />
      <line x1="20" y1="2" x2="20" y2="17" stroke={C.brass} strokeWidth="2" />
      {[8, 12, 28, 32].map((x, i) => (
        <line key={i} x1={x} y1="6" x2={x} y2="12" stroke={C.dim} strokeWidth="1" />
      ))}
    </svg>
  );
}

// ---------- Home / Dashboard ----------
function Home({ progress, sessions, done, total, setTab }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const totalMin = sessions.reduce((a, s) => a + (s.minutes || 0), 0);
  const streak = computeStreak(sessions);

  const byKind = {};
  CURRICULUM.forEach((t) =>
    t.modules.forEach((m) => {
      byKind[m.k] = byKind[m.k] || { d: 0, n: 0 };
      byKind[m.k].n++;
      if (progress[m.id]) byKind[m.k].d++;
    })
  );

  return (
    <div className="fade-in">
      <div className="hero-row" style={S.hero}>
        <div>
          <div className="hero-kicker" style={S.heroKicker}>YOUR JOURNEY</div>
          <h1 className="hero-h1" style={S.heroH1}>From first chord to fluent improviser.</h1>
          <p className="hero-sub" style={S.heroSub}>
            From your first chord to fluent improviser. A structured Journey
            teaches notes, notation, counting, and songs in sequence — from open
            position to the 24th fret, with built-in reading mastery training.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 22, flexWrap: "wrap" }}>
            <button className="cta" style={S.cta} onClick={() => setTab("songbook")}>
              Begin the Journey →
            </button>
            <button
              className="cta-ghost"
              style={S.ctaGhost}
              onClick={() => setTab("songbook")}
            >
              Open Music Journey
            </button>
          </div>
        </div>
        <ProgressRing pct={pct} />
      </div>

      <div className="stat-row" style={S.statRow}>
        <Stat label="Modules Mastered" value={`${done}/${total}`} accent={C.brass} />
        <Stat label="Practice Time" value={fmtMin(totalMin)} accent={C.green} />
        <Stat label="Day Streak" value={`${streak}`} accent={C.ember} />
        <Stat label="Sessions Logged" value={`${sessions.length}`} accent={C.brassHi} />
      </div>

      <h2 style={S.sectionH}>Discipline Progress</h2>
      <div style={S.kindGrid}>
        {Object.keys(KIND_LABEL).map((k) => {
          const d = byKind[k] || { d: 0, n: 0 };
          const p = d.n ? Math.round((d.d / d.n) * 100) : 0;
          return (
            <div key={k} style={S.kindCard} className="lift">
              <div style={{ ...S.kindDot, background: KIND_COLOR[k] }} />
              <div style={S.kindName}>{KIND_LABEL[k]}</div>
              <div style={S.kindPct}>{p}%</div>
              <div style={S.bar}>
                <div
                  style={{
                    ...S.barFill,
                    width: `${p}%`,
                    background: KIND_COLOR[k],
                  }}
                />
              </div>
              <div style={S.kindSub}>
                {d.d} of {d.n} modules
              </div>
            </div>
          );
        })}
      </div>

      <h2 style={S.sectionH}>Recent Sessions</h2>
      {sessions.length === 0 ? (
        <div style={S.empty}>
          No sessions yet. Head to the Record tab and capture your first take.
        </div>
      ) : (
        <div style={S.sessList}>
          {sessions.slice(0, 6).map((s, i) => (
            <div key={i} style={S.sessRow}>
              <span style={{ color: C.brassHi }}>♪</span>
              <span style={{ flex: 1 }}>{s.label || "Practice"}</span>
              <span style={{ color: C.dim }}>{fmtMin(s.minutes)}</span>
              <span style={{ color: C.dim, fontSize: 12 }}>
                {new Date(s.at).toLocaleDateString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProgressRing({ pct }) {
  const r = 70;
  const circ = 2 * Math.PI * r;
  const off = circ - (pct / 100) * circ;
  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <svg width="180" height="180" viewBox="0 0 180 180">
        <circle cx="90" cy="90" r={r} fill="none" stroke={C.line} strokeWidth="10" />
        <circle
          cx="90"
          cy="90"
          r={r}
          fill="none"
          stroke={C.brass}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={off}
          transform="rotate(-90 90 90)"
          style={{ transition: "stroke-dashoffset 1s ease" }}
        />
      </svg>
      <div style={S.ringText}>
        <div style={{ fontSize: 42, fontFamily: FONT_DISPLAY, color: C.brassHi }}>
          {pct}%
        </div>
        <div style={{ fontSize: 12, color: C.dim, letterSpacing: 2 }}>COMPLETE</div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div style={S.stat} className="lift">
      <div style={{ ...S.statVal, color: accent }}>{value}</div>
      <div style={S.statLabel}>{label}</div>
    </div>
  );
}

// ---------- Learning Path ----------
function Path({ progress, toggleDone }) {
  const [open, setOpen] = useState(null);
  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>The Learning Path</h1>
      <p style={S.pageSub}>
        Four tiers, twenty-three modules. Tap a module to mark it mastered — your
        progress is saved automatically.
      </p>
      {CURRICULUM.map((tier) => (
        <div key={tier.tier} style={{ marginBottom: 34 }}>
          <div style={S.tierHead}>
            <span style={{ ...S.tierDot, background: tier.color }} />
            <span style={S.tierName}>{tier.tier}</span>
            <span style={S.tierCount}>
              {tier.modules.filter((m) => progress[m.id]).length}/
              {tier.modules.length}
            </span>
          </div>
          <div style={S.moduleGrid}>
            {tier.modules.map((m) => {
              const done = !!progress[m.id];
              return (
                <div
                  key={m.id}
                  className="lift"
                  style={{
                    ...S.moduleCard,
                    borderColor: done ? tier.color : C.line,
                    opacity: done ? 1 : 0.94,
                  }}
                  onClick={() => setOpen(open === m.id ? null : m.id)}
                >
                  <div style={S.modTop}>
                    <span
                      style={{
                        ...S.kindTag,
                        color: KIND_COLOR[m.k],
                        borderColor: KIND_COLOR[m.k],
                      }}
                    >
                      {KIND_LABEL[m.k]}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDone(m.id);
                      }}
                      style={{
                        ...S.check,
                        background: done ? tier.color : "transparent",
                        borderColor: done ? tier.color : C.dim,
                        color: done ? C.bg : "transparent",
                      }}
                    >
                      ✓
                    </button>
                  </div>
                  <div style={S.modTitle}>{m.t}</div>
                  <div style={S.modMin}>~{m.min} min</div>
                  {open === m.id && (
                    <div style={S.modBody}>{lessonBlurb(m)}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function lessonBlurb(m) {
  const map = {
    theory:
      "Concept-first lesson with diagrams. Work through the explanation, then drill the related exercises in the Fretboard and Chord Lab tabs to lock it in.",
    practical:
      "Hands-on technique. Set a slow tempo, loop the pattern in the Record tab, and gradually increase speed while keeping it clean.",
    sightread:
      "Open the Sight-Reading tab and generate fresh exercises at this difficulty. Aim to read in real time without stopping.",
    songwrite:
      "Use the Songwriter tab to build progressions and melodies that apply this idea. Record a demo and log the session.",
  };
  return map[m.k];
}

// ---------- Interactive Fretboard ----------
function Fretboard() {
  const [root, setRoot] = useState("C");
  const [scale, setScale] = useState("Major Pentatonic");
  const [showNames, setShowNames] = useState(true);
  const FRETS = 15;

  const scaleSet = useMemo(() => {
    const rootIdx = NOTES.indexOf(root);
    return new Set(SCALES[scale].map((iv) => (rootIdx + iv) % 12));
  }, [root, scale]);

  const audio = useRef(null);
  const playNote = (midi) => {
    try {
      if (!audio.current)
        audio.current = new (window.AudioContext || window.webkitAudioContext)();
      const ctx = audio.current;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
      o.start();
      o.stop(ctx.currentTime + 1.2);
    } catch (e) {}
  };

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Interactive Fretboard</h1>
      <p style={S.pageSub}>
        Visualize any scale and hear each note. Root notes glow brightest. Click a
        dot to play it.
      </p>

      <div style={S.controls}>
        <Select label="Root" value={root} options={NOTES} onChange={setRoot} />
        <Select
          label="Scale"
          value={scale}
          options={Object.keys(SCALES)}
          onChange={setScale}
        />
        <label style={S.toggle}>
          <input
            type="checkbox"
            checked={showNames}
            onChange={(e) => setShowNames(e.target.checked)}
          />
          <span>Show note names</span>
        </label>
      </div>

      <div style={S.fbWrap}>
        <div style={{ minWidth: 760 }}>
          {STD_TUNING.slice().reverse().map((openNote, rowIdx) => {
            const stringIdx = 5 - rowIdx; // 5 = high E row at top
            const openMidi = OPEN_MIDI[stringIdx];
            const openNoteIdx = NOTES.indexOf(openNote);
            return (
              <div key={rowIdx} style={S.fbRow}>
                <div style={S.fbOpen}>{openNote}</div>
                {Array.from({ length: FRETS + 1 }).map((_, fret) => {
                  const nIdx = (openNoteIdx + fret) % 12;
                  const inScale = scaleSet.has(nIdx);
                  const isRoot = NOTES[nIdx] === root;
                  return (
                    <div
                      key={fret}
                      style={{
                        ...S.fbCell,
                        borderLeft:
                          fret === 0 ? `4px solid ${C.brassHi}` : `1px solid ${C.line}`,
                      }}
                    >
                      {inScale && (
                        <button
                          onClick={() => playNote(openMidi + fret)}
                          className="fret-dot"
                          style={{
                            ...S.fbDot,
                            background: isRoot ? C.ember : C.brass,
                            boxShadow: isRoot
                              ? `0 0 12px ${C.ember}`
                              : "none",
                            color: isRoot ? "#fff" : C.bg,
                          }}
                        >
                          {showNames ? NOTES[nIdx] : ""}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })}
          <div style={S.fbNums}>
            <div style={S.fbOpen} />
            {Array.from({ length: FRETS + 1 }).map((_, f) => (
              <div key={f} style={S.fbNum}>
                {[0, 3, 5, 7, 9, 12, 15].includes(f) ? f : ""}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={S.infoBox}>
        <strong style={{ color: C.brassHi }}>{root} {scale}</strong> —{" "}
        {SCALES[scale]
          .map((iv) => NOTES[(NOTES.indexOf(root) + iv) % 12])
          .join("  ·  ")}
      </div>
    </div>
  );
}

// ---------- Chord Lab ----------
function ChordLab() {
  const [shape, setShape] = useState("C");
  const [root, setRoot] = useState("C");
  const [quality, setQuality] = useState("Major");

  const built = useMemo(() => {
    const r = NOTES.indexOf(root);
    return CHORDS[quality].map((iv) => NOTES[(r + iv) % 12]);
  }, [root, quality]);

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Chord Lab</h1>
      <p style={S.pageSub}>
        Study real fingerings and understand the theory underneath every chord.
      </p>

      <div style={S.twoCol}>
        <div style={S.labPanel}>
          <h3 style={S.labH}>Fingering Diagrams</h3>
          <div style={S.chipRow}>
            {Object.keys(OPEN_SHAPES).map((c) => (
              <button
                key={c}
                onClick={() => setShape(c)}
                style={{
                  ...S.chip,
                  background: shape === c ? C.brass : C.panel2,
                  color: shape === c ? C.bg : C.ink,
                }}
              >
                {c}
              </button>
            ))}
          </div>
          <ChordDiagram name={shape} frets={OPEN_SHAPES[shape]} />
        </div>

        <div style={S.labPanel}>
          <h3 style={S.labH}>Chord Builder</h3>
          <Select label="Root" value={root} options={NOTES} onChange={setRoot} />
          <Select
            label="Quality"
            value={quality}
            options={Object.keys(CHORDS)}
            onChange={setQuality}
          />
          <div style={S.builderOut}>
            <div style={{ fontSize: 30, fontFamily: FONT_DISPLAY, color: C.brassHi }}>
              {root}
              <span style={{ fontSize: 16, color: C.dim }}> {quality}</span>
            </div>
            <div style={{ marginTop: 14, display: "flex", gap: 10, flexWrap: "wrap" }}>
              {built.map((n, i) => (
                <div key={i} style={S.noteChip}>
                  <span style={{ fontSize: 18, color: C.ink }}>{n}</span>
                  <span style={{ fontSize: 10, color: C.dim }}>
                    {["R", "3", "5", "7", "9"][i] || ""}
                  </span>
                </div>
              ))}
            </div>
            <p style={S.builderNote}>
              Intervals: {CHORDS[quality].join(" · ")} semitones from the root.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChordDiagram({ name, frets }) {
  const W = 200, H = 240, strings = 6, fretsN = 4;
  const left = 30, top = 40, gw = 130, gh = 150;
  const sx = gw / (strings - 1);
  const fy = gh / fretsN;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 240 }}>
      <text x={W / 2} y={22} textAnchor="middle" fill={C.brassHi}
        fontFamily={FONT_DISPLAY} fontSize="24">{name}</text>
      {/* nut */}
      <rect x={left} y={top - 4} width={gw} height={4} fill={C.brassHi} />
      {/* strings */}
      {Array.from({ length: strings }).map((_, i) => (
        <line key={i} x1={left + i * sx} y1={top} x2={left + i * sx}
          y2={top + gh} stroke={C.dim} strokeWidth="1" />
      ))}
      {/* frets */}
      {Array.from({ length: fretsN + 1 }).map((_, i) => (
        <line key={i} x1={left} y1={top + i * fy} x2={left + gw}
          y2={top + i * fy} stroke={C.line} strokeWidth="1" />
      ))}
      {/* markers */}
      {frets.map((f, i) => {
        const x = left + i * sx;
        if (f === null)
          return <text key={i} x={x} y={top - 10} textAnchor="middle"
            fill={C.ember} fontSize="14">×</text>;
        if (f === 0)
          return <circle key={i} cx={x} cy={top - 12} r="5" fill="none"
            stroke={C.ink} strokeWidth="1.5" />;
        return <circle key={i} cx={x} cy={top + (f - 0.5) * fy} r="9"
          fill={C.brass} />;
      })}
    </svg>
  );
}

// ---------- Sight-Reading Trainer ----------
function SightReader() {
  const [level, setLevel] = useState("Beginner");
  const [exercise, setExercise] = useState(null);
  const [reveal, setReveal] = useState(false);

  const gen = () => {
    const ranges = {
      Beginner: { lo: 64, hi: 71, count: 8, durs: [1] },
      Intermediate: { lo: 60, hi: 76, count: 12, durs: [0.5, 1] },
      Advanced: { lo: 55, hi: 81, count: 16, durs: [0.25, 0.5, 1] },
      Expert: { lo: 50, hi: 84, count: 20, durs: [0.25, 0.5, 0.75, 1] },
    };
    const r = ranges[level];
    const notes = [];
    for (let i = 0; i < r.count; i++) {
      const m = r.lo + Math.floor(Math.random() * (r.hi - r.lo));
      notes.push({ midi: m, dur: r.durs[Math.floor(Math.random() * r.durs.length)] });
    }
    setExercise(notes);
    setReveal(false);
  };

  useEffect(() => { gen(); /* eslint-disable-next-line */ }, [level]);

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Professional Sight-Reading</h1>
      <p style={S.pageSub}>
        Generate fresh notation on the treble staff. Read it in real time, then
        reveal note names to check yourself. Difficulty scales from single
        quarter-notes to dense expert passages.
      </p>

      <div style={S.controls}>
        <div style={S.chipRow}>
          {["Beginner", "Intermediate", "Advanced", "Expert"].map((l) => (
            <button key={l} onClick={() => setLevel(l)}
              style={{ ...S.chip, background: level === l ? C.ember : C.panel2,
                color: level === l ? "#fff" : C.ink }}>
              {l}
            </button>
          ))}
        </div>
        <button className="cta" style={S.cta} onClick={gen}>↻ New Exercise</button>
        <button className="cta-ghost" style={S.ctaGhost}
          onClick={() => setReveal((r) => !r)}>
          {reveal ? "Hide" : "Reveal"} Names
        </button>
      </div>

      {exercise && <Staff notes={exercise} reveal={reveal} />}
    </div>
  );
}

function Staff({ notes, reveal }) {
  // treble clef staff. E4(64) sits on bottom line.
  const W = Math.max(700, notes.length * 56 + 80);
  const H = 200;
  const top = 60, gap = 14; // line spacing
  const lineY = (i) => top + i * gap; // i: 0 top line .. 4 bottom line
  // staff lines from E5(76 top line=F5? ) — use standard: lines E4? We'll map by step.
  // Map midi -> diatonic step position. Use C major step index.
  const stepOf = (midi) => {
    const oct = Math.floor(midi / 12) - 1;
    const pcStep = { 0:0,2:1,4:2,5:3,7:4,9:5,11:6 };
    const pc = midi % 12;
    const nearest = [0,2,4,5,7,9,11].reduce((a,b)=>Math.abs(b-pc)<Math.abs(a-pc)?b:a,0);
    return oct * 7 + (pcStep[nearest] ?? 0);
  };
  // Reference: bottom line = E4 (midi 64) step
  const baseStep = stepOf(64);
  const yFor = (midi) => {
    const s = stepOf(midi) - baseStep; // 0 at bottom line
    return lineY(4) - (s * gap) / 2;
  };

  const audio = useRef(null);
  const play = (midi) => {
    try {
      if (!audio.current) audio.current = new (window.AudioContext||window.webkitAudioContext)();
      const ctx = audio.current;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type="triangle"; o.frequency.value=440*Math.pow(2,(midi-69)/12);
      o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.001,ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.22,ctx.currentTime+0.01);
      g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+0.6);
      o.start(); o.stop(ctx.currentTime+0.7);
    } catch(e){}
  };

  const nameOf = (midi) => NOTES[midi % 12] + (Math.floor(midi/12)-1);

  let x = 60;
  return (
    <div style={S.staffWrap}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%">
        {/* staff lines */}
        {[0,1,2,3,4].map(i=>(
          <line key={i} x1="20" y1={lineY(i)} x2={W-20} y2={lineY(i)}
            stroke={C.dim} strokeWidth="1"/>
        ))}
        {/* treble clef glyph */}
        <text x="26" y={lineY(4)+6} fontSize="64" fill={C.brassHi}
          fontFamily="serif">&#119070;</text>
        {notes.map((n,i)=>{
          const cx = x; x += 52;
          const cy = yFor(n.midi);
          const filled = n.dur <= 0.5;
          // ledger lines
          const ledgers=[];
          if (cy > lineY(4)) for(let ly=lineY(4)+gap; ly<=cy+1; ly+=gap)
            ledgers.push(ly);
          if (cy < lineY(0)) for(let ly=lineY(0)-gap; ly>=cy-1; ly-=gap)
            ledgers.push(ly);
          return (
            <g key={i} onClick={()=>play(n.midi)} style={{cursor:"pointer"}}>
              {ledgers.map((ly,k)=>(
                <line key={k} x1={cx-12} y1={ly} x2={cx+12} y2={ly}
                  stroke={C.dim} strokeWidth="1"/>
              ))}
              <ellipse cx={cx} cy={cy} rx="8" ry="6"
                fill={filled?C.ink:"none"} stroke={C.ink} strokeWidth="1.6"
                transform={`rotate(-20 ${cx} ${cy})`}/>
              <line x1={cx+7} y1={cy} x2={cx+7} y2={cy-34}
                stroke={C.ink} strokeWidth="1.6"/>
              {reveal && (
                <text x={cx} y={H-14} textAnchor="middle" fill={C.brassHi}
                  fontSize="13" fontFamily={FONT_BODY}>{nameOf(n.midi)}</text>
              )}
            </g>
          );
        })}
      </svg>
      <div style={{textAlign:"center",color:C.dim,fontSize:13,marginTop:8}}>
        Click any note to hear it. Filled heads = shorter values.
      </div>
    </div>
  );
}

// ============================================================
// READING COURSE — a Leavitt "Modern Method" style sight-reading &
// sight-WRITING program. Teaches the staff, note values, rests, and time
// signatures as interactive tutorials, then builds reading & writing of
// real melodic phrases — string-by-string, then position-by-position
// across the whole neck (frets 1–24). No tab: standard notation only.
// Modeled on William Leavitt, A Modern Method for Guitar, Vol. 1–3.
// ============================================================

// --- Music helpers ----------------------------------------------------
const PC_TO_LETTER = { 0: 0, 1: 0, 2: 1, 3: 1, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4, 9: 5, 10: 5, 11: 6 };
const PC_IS_SHARP = { 1: true, 3: true, 6: true, 8: true, 10: true };
const SHARP_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const FLAT_NAMES = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];

function midiToStep(midi) {
  const oct = Math.floor(midi / 12) - 1;
  return oct * 7 + PC_TO_LETTER[midi % 12];
}
function midiName(midi, flats = false) {
  return (flats ? FLAT_NAMES : SHARP_NAMES)[midi % 12] + (Math.floor(midi / 12) - 1);
}
function letterOf(midi) { return ["C", "D", "E", "F", "G", "A", "B"][PC_TO_LETTER[midi % 12]]; }
function locationsFor(midi, loFret, hiFret) {
  const out = [];
  OPEN_MIDI.forEach((open, str) => {
    const fret = midi - open;
    if (fret >= loFret && fret <= hiFret && fret >= 0 && fret <= 24)
      out.push({ string: str, fret });
  });
  return out;
}
function notesInPosition(pos, key) {
  const scale = [0, 2, 4, 5, 7, 9, 11].map((iv) => (key.root + iv) % 12);
  const set = new Set(scale);
  const out = [];
  OPEN_MIDI.forEach((open) => {
    for (let f = pos.lo; f <= pos.hi; f++) {
      const m = open + f;
      if (set.has(m % 12)) out.push(m);
    }
  });
  return Array.from(new Set(out)).sort((a, b) => a - b);
}

// --- Audio ------------------------------------------------------------
// --- Realistic guitar synthesis (Karplus-Strong plucked string) -------
// A shared module-level setting lets every caller use the chosen instrument
// without threading it through every call site.
const GUITAR = { instrument: "acoustic" };
const INSTRUMENTS = {
  acoustic: { label: "Steel-string Acoustic", decay: 0.992, bright: 0.55, body: 1.0, drive: 0, attack: 1.0 },
  nylon: { label: "Nylon Classical", decay: 0.985, bright: 0.30, body: 0.85, drive: 0, attack: 0.7 },
  electric: { label: "Electric (clean)", decay: 0.994, bright: 0.70, body: 0.6, drive: 0, attack: 0.9 },
  distortion: { label: "Distortion", decay: 0.996, bright: 0.85, body: 0.5, drive: 1, attack: 1.0 },
};

function useTone() {
  const ctx = React.useRef(null);
  const masterRef = React.useRef(null);
  const get = () => {
    if (!ctx.current) {
      const c = new (window.AudioContext || window.webkitAudioContext)();
      const master = c.createGain();
      master.gain.value = 0.9;
      // gentle "body" resonance via a peaking filter
      const body = c.createBiquadFilter();
      body.type = "peaking";
      body.frequency.value = 200;
      body.Q.value = 0.8;
      body.gain.value = 4;
      master.connect(body);
      body.connect(c.destination);
      ctx.current = c;
      masterRef.current = master;
    }
    return ctx.current;
  };

  // Pluck a string using Karplus-Strong: a short noise burst fed through a
  // tuned delay line with a lowpass in the feedback loop = realistic decay.
  const play = React.useCallback((midi, dur = 0.6, when = 0, instrument) => {
    try {
      const c = get();
      const inst = INSTRUMENTS[instrument || GUITAR.instrument] || INSTRUMENTS.acoustic;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const t0 = c.currentTime + when;
      const N = Math.max(2, Math.round(c.sampleRate / freq));

      // Excitation: filtered noise burst (the "pick")
      const burstLen = Math.floor(c.sampleRate * 0.02 * inst.attack);
      const buf = c.createBuffer(1, c.sampleRate * Math.min(dur + 0.5, 3), c.sampleRate);
      const data = buf.getChannelData(0);
      // seed the first N samples with noise (the string displacement)
      let prev = 0;
      for (let i = 0; i < data.length; i++) {
        if (i < N) {
          const noise = (Math.random() * 2 - 1);
          data[i] = noise * (i < burstLen ? 1 : 0.4);
        } else {
          // Karplus-Strong averaging filter with brightness control
          const fb = inst.decay;
          const avg = inst.bright * data[i - N] + (1 - inst.bright) * prev;
          data[i] = avg * fb;
          prev = data[i - N];
        }
      }

      const src = c.createBufferSource();
      src.buffer = buf;
      let node = src;

      // Distortion: waveshaper for grit + sustain
      if (inst.drive) {
        const ws = c.createWaveShaper();
        const curve = new Float32Array(1024);
        const k = 18;
        for (let i = 0; i < 1024; i++) {
          const x = (i / 512) - 1;
          curve[i] = (1 + k) * x / (1 + k * Math.abs(x));
        }
        ws.curve = curve;
        ws.oversample = "4x";
        const pre = c.createGain(); pre.gain.value = 6;
        const post = c.createGain(); post.gain.value = 0.5;
        const tone = c.createBiquadFilter();
        tone.type = "lowpass"; tone.frequency.value = 3200;
        node.connect(pre); pre.connect(ws); ws.connect(tone); tone.connect(post);
        node = post;
      }

      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(inst.body * 0.5, t0 + 0.006);
      g.gain.setTargetAtTime(0.0001, t0 + dur * 0.6, dur * 0.4);
      node.connect(g);
      g.connect(masterRef.current);
      src.start(t0);
      src.stop(t0 + Math.min(dur + 0.5, 3));
    } catch (e) {}
  }, []);

  const click = React.useCallback((accent = false, when = 0) => {
    try {
      const c = get();
      const o = c.createOscillator(), g = c.createGain();
      o.type = "square";
      o.frequency.value = accent ? 1600 : 1000;
      o.connect(g); g.connect(c.destination);
      const t = c.currentTime + when;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(accent ? 0.18 : 0.1, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      o.start(t); o.stop(t + 0.07);
    } catch (e) {}
  }, []);
  return { play, click };
}

// --- Fingering advisor -----------------------------------------------
// Given a fret within a position window, recommend the left-hand finger.
// In "position playing" finger 1 covers the lowest fret of the 4-fret span.
function fingerFor(fret, posLo) {
  if (fret === 0) return "0"; // open string
  // In open position the index finger plays fret 1; in closed positions the
  // index finger plays the lowest fret of the span.
  const anchor = posLo === 0 ? 1 : posLo;
  const rel = fret - anchor;
  const f = Math.max(1, Math.min(4, rel + 1));
  return String(f);
}
const FINGER_NAME = { "0": "open", "1": "index", "2": "middle", "3": "ring", "4": "pinky" };

// --- Notation renderer ------------------------------------------------
// Renders a measure-aware phrase with clef, time signature, key signature,
// note values (whole/half/quarter/eighth), rests, beaming for eighths,
// bar lines, ledger lines, accidentals. Guitar 8va treble clef.
function PhraseStaff({ phrase, keySig, ts = [4, 4], width = 700, showNames = false,
  highlightIdx = -1, onNoteClick, showClef = true }) {
  const top = 58, gap = 11;
  const lineY = (i) => top + i * gap;
  const baseStep = midiToStep(64); // E4 bottom line
  const yFor = (midi) => lineY(4) - (midiToStep(midi) - baseStep) * (gap / 2);
  const sharpKey = keySig.acc !== "b";
  const flats = keySig.acc === "b";

  let x = showClef ? 30 : 12;
  const clefW = showClef ? 36 : 0;
  const sigW = keySig.sf.length * 9 + (keySig.sf.length ? 8 : 0);
  const tsW = 26;
  const contentX = x + clefW + sigW + tsW;
  // group into measures by beats
  // Note `beats` are expressed in quarter-note units. A measure holds
  // ts[0] beats of the ts[1] note value, i.e. ts[0] * (4/ts[1]) quarter beats.
  const beatsPerMeasure = ts[0] * (4 / ts[1]);
  const measures = [];
  let cur = [], beats = 0;
  phrase.forEach((n) => {
    cur.push(n); beats += n.beats;
    if (beats >= beatsPerMeasure - 0.001) { measures.push(cur); cur = []; beats = 0; }
  });
  if (cur.length) measures.push(cur);
  const totalBeats = phrase.reduce((a, n) => a + n.beats, 0) || 1;
  const usable = width - contentX - 16;
  const pxPerBeat = usable / totalBeats;

  let drawX = contentX;
  let globalIdx = 0;
  const elems = [];

  measures.forEach((meas, mi) => {
    meas.forEach((n) => {
      const w = n.beats * pxPerBeat;
      const cx = drawX + w / 2;
      const idx = globalIdx++;
      if (!n.rest) {
        const cy = yFor(n.midi);
        const filled = n.beats <= 1;
        const stemUp = cy > lineY(2);
        const stemDir = stemUp ? -1 : 1;
        const stemX = stemUp ? cx + 6.5 : cx - 6.5;
        const ledgers = [];
        if (cy > lineY(4)) for (let ly = lineY(4) + gap; ly <= cy + 1; ly += gap) ledgers.push(ly);
        if (cy < lineY(0)) for (let ly = lineY(0) - gap; ly >= cy - 1; ly -= gap) ledgers.push(ly);
        const pc = n.midi % 12;
        const needAcc = (PC_IS_SHARP[pc] || false) && !keySig.sf.includes(pc);
        const hi = idx === highlightIdx;
        const col = hi ? "#d4582b" : "#241c12";
        elems.push(
          <g key={idx} style={{ cursor: onNoteClick ? "pointer" : "default" }}
            onClick={() => onNoteClick && onNoteClick(idx)}>
            {ledgers.map((ly, k) => (
              <line key={k} x1={cx - 10} y1={ly} x2={cx + 10} y2={ly} stroke="#b9a888" strokeWidth="1" />
            ))}
            {needAcc && (
              <text x={cx - 19} y={cy + 5} fontSize="19" fill={col} fontFamily="serif">
                {flats ? "\u266D" : "\u266F"}
              </text>
            )}
            <ellipse cx={cx} cy={cy} rx="7" ry="5.3" fill={filled ? col : "none"}
              stroke={col} strokeWidth="1.6" transform={`rotate(-20 ${cx} ${cy})`} />
            {n.beats < 4 && (
              <line x1={stemX} y1={cy} x2={stemX} y2={cy + stemDir * 30} stroke={col} strokeWidth="1.5" />
            )}
            {n.beats === 0.5 && (
              <path d={`M ${stemX} ${cy + stemDir * 30} q 7 ${stemDir * 4} 6 ${stemDir * 12}`}
                fill="none" stroke={col} strokeWidth="1.5" />
            )}
            {n.dotted && <circle cx={cx + 12} cy={cy} r="1.8" fill={col} />}
            {showNames && (
              <text x={cx} y={lineY(4) + 44} textAnchor="middle" fill="#7a5b22"
                fontSize="11.5" fontFamily="'Outfit',sans-serif">{midiName(n.midi, flats)}</text>
            )}
          </g>
        );
      } else {
        // rest glyph
        const ry = lineY(2);
        elems.push(
          <g key={idx}>
            {n.beats >= 4 && <rect x={cx - 9} y={lineY(1) - 1} width="18" height="5" fill="#241c12" />}
            {n.beats === 2 && <rect x={cx - 9} y={lineY(2) - 5} width="18" height="5" fill="#241c12" />}
            {n.beats === 1 && (
              <text x={cx - 6} y={ry + 6} fontSize="26" fill="#241c12" fontFamily="serif">{"\u{1D13D}"}</text>
            )}
            {n.beats === 0.5 && (
              <text x={cx - 5} y={ry + 6} fontSize="24" fill="#241c12" fontFamily="serif">{"\u{1D13E}"}</text>
            )}
          </g>
        );
      }
      drawX += w;
    });
    // bar line
    elems.push(
      <line key={`bar${mi}`} x1={drawX} y1={lineY(0)} x2={drawX} y2={lineY(4)}
        stroke="#8a7a5a" strokeWidth={mi === measures.length - 1 ? 2.5 : 1.2} />
    );
  });

  return (
    <svg viewBox={`0 0 ${width} ${lineY(4) + 56}`} width="100%" style={{ display: "block" }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="12" y1={lineY(i)} x2={width - 12} y2={lineY(i)} stroke="#b9a888" strokeWidth="1" />
      ))}
      {showClef && (
        <>
          <text x="14" y={lineY(4) + 4} fontSize="58" fill="#7a5b22" fontFamily="serif">&#119070;</text>
          <text x="30" y={lineY(4) + 28} fontSize="12" fill="#7a5b22" fontStyle="italic" fontFamily="serif">8</text>
        </>
      )}
      {keySig.sf.map((pc, i) => {
        const refMidi = sharpKey ? [78, 73, 80, 75, 70, 77, 72][i] : [70, 75, 68, 73, 66, 71, 64][i];
        return (
          <text key={i} x={x + clefW + i * 9} y={yFor(refMidi) + 5} fontSize="19"
            fill="#7a5b22" fontFamily="serif">{sharpKey ? "\u266F" : "\u266D"}</text>
        );
      })}
      <text x={x + clefW + sigW + 2} y={lineY(2) + 2} fontSize="22" fill="#241c12"
        fontFamily="serif" fontWeight="bold">{ts[0]}</text>
      <text x={x + clefW + sigW + 2} y={lineY(4) + 2} fontSize="22" fill="#241c12"
        fontFamily="serif" fontWeight="bold">{ts[1]}</text>
      {elems}
    </svg>
  );
}

// --- Mini fretboard ---------------------------------------------------
function MiniFretboard({ lo, hi, answer, onPick, picked, reveal, highlightStrings }) {
  const frets = [];
  for (let f = Math.max(0, lo - 1); f <= Math.min(24, hi + 1); f++) frets.push(f);
  const ansSet = new Set((answer || []).map((a) => `${a.string}:${a.fret}`));
  return (
    <div style={{ overflowX: "auto", background: "#171310", border: "1px solid #3a2f24",
      borderRadius: 12, padding: 12 }}>
      <div style={{ minWidth: frets.length * 40 + 36 }}>
        {[5, 4, 3, 2, 1, 0].map((str) => (
          <div key={str} style={{ display: "flex", alignItems: "center", height: 32 }}>
            <div style={{ width: 28, textAlign: "center", color: "#c8973f", fontSize: 12, flexShrink: 0 }}>
              {["E", "A", "D", "G", "B", "e"][str]}
            </div>
            {frets.map((f) => {
              const key = `${str}:${f}`;
              const isAns = ansSet.has(key);
              const isPick = picked && picked.string === str && picked.fret === f;
              const inWin = f >= lo && f <= hi;
              let bg = "transparent";
              if (reveal && isAns) bg = "#7fa650";
              else if (isPick) bg = isAns ? "#7fa650" : "#d4582b";
              return (
                <button key={f} onClick={() => onPick && onPick({ string: str, fret: f })}
                  style={{ width: 38, height: 28, flexShrink: 0,
                    borderLeft: f === 0 ? "3px solid #e8b85a" : "1px solid #3a2f24",
                    borderTop: "1px solid #3a2f24", borderRight: "1px solid #3a2f24",
                    borderBottom: "1px solid #3a2f24",
                    background: inWin ? (bg !== "transparent" ? bg : "linear-gradient(180deg,#2a2118,#1d160f)") : "#120d09",
                    borderRadius: 4, cursor: onPick ? "pointer" : "default",
                    color: "#f4ecd8", fontSize: 11, opacity: inWin ? 1 : 0.35 }}>
                  {(isPick || (reveal && isAns)) ? f : ""}
                </button>
              );
            })}
          </div>
        ))}
        <div style={{ display: "flex", marginTop: 4 }}>
          <div style={{ width: 28, flexShrink: 0 }} />
          {frets.map((f) => (
            <div key={f} style={{ width: 38, textAlign: "center", color: "#a99878", fontSize: 10, flexShrink: 0 }}>
              {[0, 3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f) ? f : ""}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// COURSE DATA — the lesson spine, modeled on Leavitt Vol 1→3
// Each lesson teaches a small set of notes / a position, then drills
// reading and writing of melodic phrases in that material.
// =====================================================================
const COURSE = [
  {
    unit: "Foundations", color: C.green,
    lessons: [
      { id: "f-staff", t: "The Staff, Clef & Note Names", kind: "tutorial", topic: "staff" },
      { id: "f-values", t: "Note Values & Counting", kind: "tutorial", topic: "values" },
      { id: "f-rests", t: "Rests & Silence", kind: "tutorial", topic: "rests" },
      { id: "f-ts", t: "Time Signatures", kind: "tutorial", topic: "ts" },
    ],
  },
  {
    unit: "Open Position — String by String", color: C.brass,
    lessons: [
      { id: "o-e1", t: "Notes on the 1st String (high E)", kind: "drill", strings: [5], lo: 0, hi: 3, key: 0 },
      { id: "o-b", t: "Notes on the 2nd String (B)", kind: "drill", strings: [4], lo: 0, hi: 3, key: 0 },
      { id: "o-g", t: "Notes on the 3rd String (G)", kind: "drill", strings: [3], lo: 0, hi: 3, key: 0 },
      { id: "o-d", t: "Notes on the 4th String (D)", kind: "drill", strings: [2], lo: 0, hi: 3, key: 0 },
      { id: "o-a", t: "Notes on the 5th String (A)", kind: "drill", strings: [1], lo: 0, hi: 3, key: 0 },
      { id: "o-e6", t: "Notes on the 6th String (low E)", kind: "drill", strings: [0], lo: 0, hi: 3, key: 0 },
      { id: "o-all", t: "Open Position — All Strings, Key of C", kind: "drill", strings: [0,1,2,3,4,5], lo: 0, hi: 3, key: 0 },
      { id: "o-g-key", t: "Open Position — Key of G (F#)", kind: "drill", strings: [0,1,2,3,4,5], lo: 0, hi: 3, key: 1 },
      { id: "o-f-key", t: "Open Position — Key of F (Bb)", kind: "drill", strings: [0,1,2,3,4,5], lo: 0, hi: 3, key: 4 },
    ],
  },
  {
    unit: "Closed Positions — Vol. 1–2 (frets 1–7)", color: C.ember,
    lessons: [
      { id: "p2", t: "Second Position", kind: "drill", lo: 2, hi: 5, key: 0 },
      { id: "p2g", t: "Second Position — Key of G", kind: "drill", lo: 2, hi: 5, key: 1 },
      { id: "p3", t: "Third Position", kind: "drill", lo: 3, hi: 6, key: 2 },
      { id: "p5", t: "Fifth Position", kind: "drill", lo: 5, hi: 8, key: 0 },
      { id: "p7", t: "Seventh Position", kind: "drill", lo: 7, hi: 10, key: 3 },
    ],
  },
  {
    unit: "High Register — Vol. 3 (frets 8–12)", color: C.brassHi,
    lessons: [
      { id: "p8", t: "Eighth Position", kind: "drill", lo: 8, hi: 11, key: 0 },
      { id: "p9", t: "Ninth Position — Key of G", kind: "drill", lo: 9, hi: 12, key: 1 },
      { id: "p12", t: "Twelfth Position", kind: "drill", lo: 12, hi: 15, key: 0 },
    ],
  },
  {
    unit: "The Extreme Neck (frets 12–24)", color: "#b06fd6",
    lessons: [
      { id: "p15", t: "Fifteenth Position", kind: "drill", lo: 15, hi: 18, key: 0 },
      { id: "p17", t: "Seventeenth Position — Key of D", kind: "drill", lo: 17, hi: 20, key: 2 },
      { id: "p21", t: "Twenty-First Position (to fret 24)", kind: "drill", lo: 21, hi: 24, key: 0 },
    ],
  },
];

// =====================================================================
// =====================================================================
// SIGHT-READING LAB
// True sight-reading training: procedurally generated reading studies
// across 5 levels x 7 keys x 4 time sigs x 13 positions, with a strict
// Read-Through mode (scrolls at tempo, no loop, no repeats) that
// enforces real sight-reading discipline.
// =====================================================================

// --- Levels: rhythm + range complexity --------------------------------
const SR_LEVELS = [
  { n: 1, label: "Level 1 — Quarters only",
    rhythms: [1], notesPerBar: 4, accidentals: 0, posJump: 0,
    desc: "Single-note quarter notes. The foundation of reading." },
  { n: 2, label: "Level 2 — + Half & whole notes",
    rhythms: [1, 1, 2, 4], notesPerBar: 3, accidentals: 0, posJump: 0,
    desc: "Mixed long values. Learn to sustain through full counts." },
  { n: 3, label: "Level 3 — + Eighth notes",
    rhythms: [1, 0.5, 0.5, 1], notesPerBar: 5, accidentals: 0, posJump: 0,
    desc: "Eighth-note pairs. Now you're tracking 1-&-2-& subdivisions." },
  { n: 4, label: "Level 4 — + Dotted & syncopation",
    rhythms: [1.5, 0.5, 1, 0.5, 0.5, 1], notesPerBar: 5, accidentals: 1, posJump: 0,
    desc: "Dotted quarters, ties, and the first accidentals." },
  { n: 5, label: "Level 5 — + Sixteenth notes",
    rhythms: [0.25, 0.25, 0.5, 1, 0.5, 0.5, 1], notesPerBar: 6, accidentals: 1, posJump: 0,
    desc: "Sixteenth runs. The full rhythmic palette." },
  { n: 6, label: "Level 6 — + Triplets",
    rhythms: [1/3, 1/3, 1/3, 1, 1, 0.5, 0.5], notesPerBar: 6, accidentals: 2, posJump: 0,
    desc: "Triplets mixed with straight time. The hardest meter shift." },
  { n: 7, label: "Level 7 — + Position shifts",
    rhythms: [0.5, 0.5, 0.25, 0.25, 1, 0.5, 0.5], notesPerBar: 7, accidentals: 2, posJump: 2,
    desc: "The hand moves mid-line. Pro-level neck navigation." },
  { n: 8, label: "Level 8 — Expert: dense chromatic",
    rhythms: [0.25, 0.25, 0.25, 0.25, 0.5, 0.5, 1/3, 1/3, 1/3], notesPerBar: 8, accidentals: 3, posJump: 3,
    desc: "Chromatic passing tones, dense rhythms, frequent shifts. Audition level." },
];

const SR_TIME_SIGS = [
  { ts: [4, 4], name: "4/4 (common)" },
  { ts: [3, 4], name: "3/4 (waltz)" },
  { ts: [2, 4], name: "2/4 (march)" },
  { ts: [6, 8], name: "6/8 (compound)" },
];

// --- Procedural generator --------------------------------------------
// Deterministic from a seed (so the same exercise id always regenerates
// identically — the learner can revisit a study).
function srRng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function srGenerate(levelN, keyIdx, tsIdx, posIdx, seed) {
  const lvl = SR_LEVELS[levelN - 1];
  const key = KEYS[keyIdx];
  const ts = SR_TIME_SIGS[tsIdx].ts;
  const positions = [
    { lo: 0, hi: 3 }, { lo: 2, hi: 5 }, { lo: 4, hi: 7 }, { lo: 5, hi: 8 },
    { lo: 7, hi: 10 }, { lo: 9, hi: 12 }, { lo: 10, hi: 13 }, { lo: 12, hi: 15 },
    { lo: 14, hi: 17 }, { lo: 15, hi: 18 }, { lo: 17, hi: 20 }, { lo: 19, hi: 22 },
    { lo: 21, hi: 24 },
  ];
  let pos = positions[posIdx];
  const rng = srRng(seed);

  // Build the available diatonic pitches in this position for this key
  const scale = [0, 2, 4, 5, 7, 9, 11].map((iv) => (key.root + iv) % 12);
  const inKey = new Set(scale);
  function pitchesIn(loF, hiF) {
    const out = [];
    OPEN_MIDI.forEach((open, str) => {
      for (let f = loF; f <= hiF; f++) {
        const midi = open + f;
        if (inKey.has(midi % 12)) out.push({ s: str, f, midi });
      }
    });
    // sort by midi, dedup by midi
    const seen = new Set();
    return out.filter((p) => { if (seen.has(p.midi)) return false; seen.add(p.midi); return true; })
      .sort((a, b) => a.midi - b.midi);
  }
  let pool = pitchesIn(pos.lo, pos.hi);

  const beatsPerMeasure = ts[0] * (4 / ts[1]);
  const TOTAL_BARS = 8;
  const totalBeats = beatsPerMeasure * TOTAL_BARS;
  const phrase = [];
  let beatAcc = 0;
  let lastIdx = Math.floor(pool.length / 2);
  let barIdx = 0;

  while (beatAcc < totalBeats - 0.01) {
    // pick a rhythm value that fits remaining beat budget in this bar
    const remInBar = beatsPerMeasure - (beatAcc % beatsPerMeasure);
    const fits = lvl.rhythms.filter((r) => r <= remInBar + 0.01);
    const rval = fits.length > 0 ? fits[Math.floor(rng() * fits.length)] : remInBar;

    // pick next pitch — stepwise motion preferred, jumps occasional
    const stepRange = rng() < 0.65 ? 1 : 3;
    const dir = rng() < 0.5 ? -1 : 1;
    let nextIdx = lastIdx + dir * (1 + Math.floor(rng() * stepRange));
    nextIdx = Math.max(0, Math.min(pool.length - 1, nextIdx));
    lastIdx = nextIdx;
    const p = pool[nextIdx];

    // optional chromatic accidental on level >= 4
    let useAccidental = false;
    if (lvl.accidentals > 0 && rng() < lvl.accidentals * 0.05) useAccidental = true;
    const midiFinal = p.midi + (useAccidental ? (rng() < 0.5 ? 1 : -1) : 0);

    // small chance of a rest
    if (rng() < 0.06 && phrase.length > 2) {
      phrase.push({ rest: true, b: rval });
    } else {
      // Map midiFinal back to a string/fret in current position
      const candidates = [];
      OPEN_MIDI.forEach((open, str) => {
        const fret = midiFinal - open;
        if (fret >= pos.lo && fret <= pos.hi && fret >= 0 && fret <= 24)
          candidates.push({ s: str, f: fret });
      });
      const choice = candidates[0] || { s: p.s, f: p.f };
      phrase.push({ s: choice.s, f: choice.f, b: rval });
    }

    beatAcc += rval;

    // position shift between bars
    if (Math.floor(beatAcc / beatsPerMeasure) > barIdx) {
      barIdx = Math.floor(beatAcc / beatsPerMeasure);
      if (lvl.posJump > 0 && rng() < 0.4 && barIdx > 0) {
        const newPosIdx = Math.max(0, Math.min(positions.length - 1,
          posIdx + (rng() < 0.5 ? -lvl.posJump : lvl.posJump)));
        pos = positions[newPosIdx];
        pool = pitchesIn(pos.lo, pos.hi);
        lastIdx = Math.floor(pool.length / 2);
      }
    }
  }

  return { phrase, ts, key, level: lvl, position: pos, bpm: 60 + levelN * 8 };
}

// --- Catalog size ---
const SR_CATALOG = SR_LEVELS.length * KEYS.length * SR_TIME_SIGS.length * 13 * 4; // 4 variants
// = 8 * 7 * 4 * 13 * 4 = 11,648 graded reading studies

function srExerciseAt(idx) {
  let q = idx;
  const variant = q % 4; q = Math.floor(q / 4);
  const pos = q % 13; q = Math.floor(q / 13);
  const tsi = q % SR_TIME_SIGS.length; q = Math.floor(q / SR_TIME_SIGS.length);
  const key = q % KEYS.length; q = Math.floor(q / KEYS.length);
  const lvl = (q % SR_LEVELS.length) + 1;
  const seed = (lvl * 13007) ^ (key * 977) ^ (tsi * 53) ^ (pos * 17) ^ (variant * 524287);
  return srGenerate(lvl, key, tsi, pos, seed);
}

// =====================================================================
// Read-Through Player — STRICT sight-reading mode.
// Plays the staff at a fixed tempo with a scrolling playhead. No loop,
// no pause-and-rewind, no slow-down once started. After completion the
// learner gets a grade screen.
// =====================================================================
function ReadThroughPlayer({ phrase, ts, keySig, bpm, tone, onComplete }) {
  const [phase, setPhase] = React.useState("ready"); // ready | countin | reading | done
  const [activeIdx, setActiveIdx] = React.useState(-1);
  const [countinBeat, setCountinBeat] = React.useState(0);
  const timeoutsRef = React.useRef([]);
  const startedAt = React.useRef(0);
  const beatMs = 60000 / bpm;
  const totalBeats = phrase.reduce((a, e) => a + e.b, 0);

  const stop = () => {
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    setPhase("ready"); setActiveIdx(-1);
    unregisterActivePlayer(stop);
  };

  const begin = () => {
    registerActivePlayer(stop);
    setPhase("countin");
    setCountinBeat(0);
    // 4-beat audible click count-in
    [0,1,2,3].forEach((i) => {
      timeoutsRef.current.push(setTimeout(() => {
        setCountinBeat(i + 1);
        if (tone) tone(72 + (i === 0 ? 4 : 0), 0.06, 0, "electric");
      }, i * beatMs));
    });
    timeoutsRef.current.push(setTimeout(runReadThrough, 4 * beatMs));
  };

  const runReadThrough = () => {
    setPhase("reading");
    startedAt.current = performance.now();
    let acc = 0;
    phrase.forEach((e, i) => {
      const at = acc * beatMs;
      timeoutsRef.current.push(setTimeout(() => {
        setActiveIdx(i);
        if (!e.rest && tone) {
          if (e.chord) e.chord.forEach((cn, k) => tone(sbMidi(cn.s, cn.f), Math.min(e.b * beatMs / 1200, 1.4), k * 0.01));
          else tone(sbMidi(e.s, e.f), Math.min(e.b * beatMs / 1200, 1.4));
        }
        // metronome tick on every beat
        if (Math.abs(acc - Math.round(acc)) < 0.01 && tone) {
          tone(96, 0.04, 0, "electric");
        }
      }, at));
      acc += e.b;
    });
    timeoutsRef.current.push(setTimeout(() => {
      setActiveIdx(-1);
      setPhase("done");
      unregisterActivePlayer(stop);
      if (onComplete) onComplete();
    }, totalBeats * beatMs + 250));
  };

  React.useEffect(() => () => { timeoutsRef.current.forEach(clearTimeout); }, []);

  return (
    <div style={{ background: C.panel, border: `2px solid ${C.ember}`, borderRadius: 14, padding: 18 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
        marginBottom: 10, flexWrap: "wrap", gap: 10 }}>
        <span style={{ color: C.ember, fontWeight: 700, letterSpacing: 1, fontSize: 13 }}>
          🎯 READ-THROUGH MODE · NO STOPPING · NO LOOPING
        </span>
        <span style={{ color: C.dim, fontSize: 13 }}>
          {bpm} BPM · {ts[0]}/{ts[1]} · {keySig.name} major
        </span>
      </div>

      <div style={{ background: "#f6efe0", borderRadius: 10, padding: "6px 8px", marginBottom: 12 }}>
        <TabStaff phrase={phrase} keySig={keySig} ts={ts} activeIdx={activeIdx} showCounts />
      </div>

      {phase === "ready" && (
        <div style={{ textAlign: "center", padding: "8px 0" }}>
          <p style={{ color: C.ink, lineHeight: 1.6, fontSize: 14, marginBottom: 14 }}>
            Click below to begin. You'll get a 4-beat count-in, then the staff plays at tempo.
            <br />
            <b style={{ color: C.ember }}>Play along — no pausing, no repeats, no slowing down.</b>
          </p>
          <button className="cta" style={{ ...S.cta, background: C.ember, color: "#fff", fontSize: 15 }}
            onClick={begin}>▶ Begin Read-Through</button>
        </div>
      )}
      {phase === "countin" && (
        <div style={{ textAlign: "center", padding: "12px 0" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 72, color: C.brassHi, fontWeight: 600 }}>
            {countinBeat || "—"}
          </div>
          <div style={{ color: C.dim, fontSize: 13 }}>Counting in… ready your hands</div>
        </div>
      )}
      {phase === "reading" && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ color: C.ember, fontWeight: 600 }}>● READING — keep going!</span>
          <button onClick={stop} style={{ ...S.ctaGhost, padding: "6px 14px", fontSize: 13 }}>
            Abandon
          </button>
        </div>
      )}
      {phase === "done" && (
        <div style={{ textAlign: "center", padding: "8px 0" }}>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: 36, color: C.green, fontWeight: 600 }}>
            ✓ Reading complete
          </div>
          <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6, marginTop: 8 }}>
            You played through without stopping. THAT is sight-reading.
            <br />Generate another to keep training, or step up a level.
          </p>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// SIGHT-READING LAB UI — pick a level/key/time-sig, generate a fresh
// study, practice slowly OR run it strict Read-Through.
// =====================================================================
function SightReadingLab({ tone, recordDojo }) {
  const [level, setLevel] = React.useState(1);
  const [keyIdx, setKeyIdx] = React.useState(0);
  const [tsIdx, setTsIdx] = React.useState(0);
  const [posIdx, setPosIdx] = React.useState(0);
  const [variant, setVariant] = React.useState(0);
  const [mode, setMode] = React.useState("practice"); // practice | read

  const study = React.useMemo(() => {
    const seed = (level * 13007) ^ (keyIdx * 977) ^ (tsIdx * 53) ^ (posIdx * 17) ^ (variant * 524287);
    return srGenerate(level, keyIdx, tsIdx, posIdx, seed);
  }, [level, keyIdx, tsIdx, posIdx, variant]);

  const fresh = () => setVariant((v) => (v + 1) % 1000000);

  return (
    <div className="fade-in">
      <h2 style={{ ...S.labH, fontSize: 28, marginBottom: 4 }}>Sight-Reading Lab</h2>
      <p style={{ color: C.dim, lineHeight: 1.6, marginBottom: 16, maxWidth: 700 }}>
        Over <strong>{SR_CATALOG.toLocaleString()}</strong> procedurally generated
        reading studies graded by rhythm, key, time signature, and neck position.
        Use <b>Practice</b> mode to learn a study slowly with loops; switch to
        <b> Read-Through</b> for the real test — strict tempo, no stopping, no
        repeats. <em>That</em> is sight-reading.
      </p>

      <div style={S.controls}>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Level</span>
          <select value={level} onChange={(e) => setLevel(+e.target.value)} style={S.select}>
            {SR_LEVELS.map((l) => <option key={l.n} value={l.n}>{l.label}</option>)}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Key</span>
          <select value={keyIdx} onChange={(e) => setKeyIdx(+e.target.value)} style={S.select}>
            {KEYS.map((k, i) => <option key={i} value={i}>{k.name} major</option>)}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Time signature</span>
          <select value={tsIdx} onChange={(e) => setTsIdx(+e.target.value)} style={S.select}>
            {SR_TIME_SIGS.map((t, i) => <option key={i} value={i}>{t.name}</option>)}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Position</span>
          <select value={posIdx} onChange={(e) => setPosIdx(+e.target.value)} style={S.select}>
            {["Open (0-3)","II (2-5)","IV (4-7)","V (5-8)","VII (7-10)","IX (9-12)","X (10-13)",
              "XII (12-15)","XIV (14-17)","XV (15-18)","XVII (17-20)","XIX (19-22)","XXI (21-24)"]
              .map((n, i) => <option key={i} value={i}>{n}</option>)}
          </select>
        </label>
      </div>

      <div style={{ ...S.tutCallout, fontSize: 13, marginBottom: 16 }}>
        <b style={{ color: C.brassHi }}>{SR_LEVELS[level-1].label}:</b> {SR_LEVELS[level-1].desc}
      </div>

      <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
        <button className="cta" style={S.cta} onClick={fresh}>🎲 Generate fresh study</button>
        {[["practice", "Practice (with controls)"], ["read", "Read-Through (strict)"]].map(([id, t]) => (
          <button key={id} onClick={() => setMode(id)}
            style={{ ...S.chip, padding: "10px 18px", fontSize: 14,
              background: mode === id ? (id === "read" ? C.ember : C.brass) : C.panel2,
              color: mode === id ? (id === "read" ? "#fff" : C.bg) : C.ink,
              border: mode === id && id === "read" ? `1px solid ${C.ember}` : `1px solid ${C.line}` }}>
            {t}
          </button>
        ))}
      </div>

      {mode === "practice" ? (
        <TransportPlayer phrase={study.phrase} ts={study.ts} keyIdx={keyIdx}
          bpm={study.bpm} tone={tone} fingerPos={study.position.lo}
          showCountsDefault={true} />
      ) : (
        <ReadThroughPlayer phrase={study.phrase} ts={study.ts} keySig={study.key}
          bpm={study.bpm} tone={tone}
          onComplete={() => recordDojo(`sr-L${level}-K${keyIdx}-T${tsIdx}-P${posIdx}-V${variant}`,
            "read-through", 100, level * 50, 2)} />
      )}
    </div>
  );
}


function ReadingDojo({ stats, recordDojo }) {
  const [view, setView] = React.useState("map"); // map | lesson
  const [lesson, setLesson] = React.useState(null);
  const [sub, setSub] = React.useState("course"); // course | lab
  const tone = useTone().play;

  const done = stats || {};
  const open = (l) => { setLesson(l); setView("lesson"); };

  if (view === "lesson" && lesson) {
    return (
      <div className="fade-in">
        <button className="cta-ghost" style={{ ...S.ctaGhost, marginBottom: 18 }}
          onClick={() => setView("map")}>← Back to course</button>
        {lesson.kind === "tutorial"
          ? <Tutorial topic={lesson.topic} tone={tone} lesson={lesson}
              complete={() => recordDojo(lesson.id, "tutorial", 100, 1, 2)} />
          : <LessonWorkshop lesson={lesson} tone={tone} stats={done}
              recordDojo={recordDojo} />}
      </div>
    );
  }

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Reading Course</h1>
      <p style={S.pageSub}>
        A complete sight-reading and sight-writing program. The <b>Course</b> teaches
        notation theory and reading position-by-position. The <b>Sight-Reading Lab</b>{" "}
        is the master path: thousands of fresh exercises with a strict Read-Through
        mode that forces real sight-reading discipline — no loops, no replays, no stopping.
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 22, flexWrap: "wrap" }}>
        {[["course", "📖 Course"],
          ["lab", "🎯 Sight-Reading Lab (11,648 studies)"]].map(([id, t]) => (
          <button key={id} onClick={() => setSub(id)}
            style={{ ...S.chip, padding: "10px 20px", fontSize: 14.5,
              background: sub === id ? C.brass : C.panel2, color: sub === id ? C.bg : C.ink }}>
            {t}
          </button>
        ))}
      </div>

      {sub === "lab" ? (
        <SightReadingLab tone={tone} recordDojo={recordDojo} />
      ) : (
        <>
          {COURSE.map((u) => (
            <div key={u.unit} style={{ marginBottom: 30 }}>
              <div style={S.tierHead}>
                <span style={{ ...S.tierDot, background: u.color }} />
                <span style={S.tierName}>{u.unit}</span>
                <span style={S.tierCount}>
                  {u.lessons.filter((l) => courseDone(done, l.id)).length}/{u.lessons.length}
            </span>
          </div>
          <div style={S.moduleGrid}>
            {u.lessons.map((l) => {
              const d = courseDone(done, l.id);
              return (
                <div key={l.id} className="lift" onClick={() => open(l)}
                  style={{ ...S.moduleCard, borderColor: d ? u.color : C.line }}>
                  <div style={S.modTop}>
                    <span style={{ ...S.kindTag, color: l.kind === "tutorial" ? C.brassHi : C.ember,
                      borderColor: l.kind === "tutorial" ? C.brassHi : C.ember }}>
                      {l.kind === "tutorial" ? "Tutorial" : "Read + Write"}
                    </span>
                    {d && <span style={{ color: u.color, fontSize: 18 }}>✓</span>}
                  </div>
                  <div style={S.modTitle}>{l.t}</div>
                  <div style={S.modMin}>
                    {l.kind === "tutorial" ? "Learn the concept"
                      : `Frets ${l.lo}–${l.hi} · Key of ${KEYS[l.key].name}`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
        </>
      )}
    </div>
  );
}
function courseDone(stats, id) {
  return Object.keys(stats || {}).some((k) => k.startsWith(`${id}:`));
}

// =====================================================================
// TUTORIALS
// =====================================================================
function Tutorial({ topic, tone, complete }) {
  const C_KEY = KEYS[0];
  if (topic === "staff") {
    const demo = [60, 62, 64, 65, 67, 69, 71, 72].map((m) => ({ midi: m, beats: 1 }));
    return (
      <TutorialFrame title="The Staff, Clef & Note Names" complete={complete}>
        <p style={S.tutP}>
          Music is written on a <b>staff</b> of five lines and four spaces. A note's
          vertical position tells you its pitch — higher on the staff means higher in
          sound. Guitar music uses the <b>treble clef</b> with a small <b>8</b> below
          it, meaning the guitar sounds one octave lower than written.
        </p>
        <p style={S.tutP}>
          The seven letter names <b>A B C D E F G</b> repeat up the staff. Below is a
          C-major scale — click any note to hear it and see its name.
        </p>
        <div style={S.staffCard}>
          <ClickableScale notes={demo} keySig={C_KEY} tone={tone} />
        </div>
        <div style={S.tutCallout}>
          <b>Lines</b> (bottom to top) spell E–G–B–D–F · "Every Good Boy Does Fine".
          <br /><b>Spaces</b> spell F–A–C–E. <b>Ledger lines</b> extend the staff for
          notes above or below it — middle C sits on the first ledger line below.
        </div>
      </TutorialFrame>
    );
  }
  if (topic === "values") {
    const items = [
      ["Whole note", 4, "open head, no stem — held 4 beats"],
      ["Half note", 2, "open head + stem — 2 beats"],
      ["Quarter note", 1, "filled head + stem — 1 beat"],
      ["Eighth note", 0.5, "filled head + stem + flag — ½ beat"],
    ];
    return (
      <TutorialFrame title="Note Values & Counting" complete={complete}>
        <p style={S.tutP}>
          A note's shape tells you <b>how long</b> it lasts. In 4/4 time the beats are
          counted <b>1 2 3 4</b>. Each value below lasts a different number of beats.
          Tap "play" to hear each against a steady pulse.
        </p>
        {items.map(([name, beats, desc]) => (
          <div key={name} style={S.valueRow}>
            <div style={{ width: 130, flexShrink: 0 }}>
              <div style={{ color: C.brassHi, fontWeight: 600 }}>{name}</div>
              <div style={{ color: C.dim, fontSize: 12.5 }}>{desc}</div>
            </div>
            <div style={{ flex: 1 }}>
              <ValueDemo beats={beats} tone={tone} />
            </div>
          </div>
        ))}
        <div style={S.tutCallout}>
          A <b>dot</b> after a note adds half its value: a dotted half note = 2 + 1 = 3
          beats. A <b>tie</b> joins two notes into one sustained sound.
        </div>
      </TutorialFrame>
    );
  }
  if (topic === "rests") {
    return (
      <TutorialFrame title="Rests & Silence" complete={complete}>
        <p style={S.tutP}>
          Silence is written too. Every note value has a matching <b>rest</b> of the
          same length. Counting never stops during a rest — you keep the pulse and
          simply don't play. The phrase below mixes notes and rests in 4/4.
        </p>
        <div style={S.staffCard}>
          <PhraseStaff keySig={KEYS[0]} ts={[4, 4]} phrase={[
            { midi: 67, beats: 1 }, { rest: true, beats: 1 },
            { midi: 64, beats: 1 }, { rest: true, beats: 1 },
            { midi: 60, beats: 2 }, { rest: true, beats: 2 },
          ]} />
        </div>
        <button className="cta" style={S.cta}
          onClick={() => {
            [[67,0],[64,2],[60,3]].forEach(([m,b]) => tone(m, 0.5, b*0.5));
          }}>♪ Hear it</button>
        <div style={S.tutCallout}>
          Whole rest: a block hanging below the 4th line. Half rest: a block sitting on
          the middle line. Quarter rest: a squiggle. Eighth rest: a slanted stroke with
          a flag.
        </div>
      </TutorialFrame>
    );
  }
  // time signatures
  const examples = [
    [[4, 4], "Common time — 4 quarter-note beats per measure. The most common meter.", [60,62,64,65]],
    [[3, 4], "Waltz time — 3 quarter-note beats per measure.", [60,64,67]],
    [[2, 4], "March feel — 2 beats per measure.", [60,67]],
    [[6, 8], "Compound — 6 eighth-note beats, felt in two groups of three.", [60,62,64,65,67,69]],
  ];
  return (
    <TutorialFrame title="Time Signatures" complete={complete}>
      <p style={S.tutP}>
        The two stacked numbers after the clef are the <b>time signature</b>. The{" "}
        <b>top</b> number is how many beats fill each measure; the <b>bottom</b> number
        says which note value gets one beat (4 = quarter note, 8 = eighth note). Bar
        lines divide the music into these measures.
      </p>
      {examples.map(([ts, desc, notes]) => (
        <div key={ts.join("/")} style={{ marginBottom: 16 }}>
          <div style={{ color: C.brassHi, fontWeight: 600, marginBottom: 4 }}>{ts[0]}/{ts[1]}</div>
          <div style={{ color: C.dim, fontSize: 13.5, marginBottom: 6 }}>{desc}</div>
          <div style={S.staffCard}>
            <PhraseStaff keySig={KEYS[0]} ts={ts}
              phrase={notes.map((m) => ({ midi: m, beats: ts[1] === 8 ? 0.5 : 1 }))} />
          </div>
        </div>
      ))}
    </TutorialFrame>
  );
}

function TutorialFrame({ title, children, complete }) {
  const [done, setDone] = React.useState(false);
  return (
    <div style={S.dojoPanel}>
      <h2 style={{ ...S.labH, fontSize: 26 }}>{title}</h2>
      {children}
      <div style={{ marginTop: 22, display: "flex", justifyContent: "flex-end" }}>
        <button className="cta" style={{ ...S.cta, opacity: done ? 0.6 : 1 }}
          onClick={() => { setDone(true); complete(); }}>
          {done ? "✓ Marked complete" : "Mark lesson complete"}
        </button>
      </div>
    </div>
  );
}

function ClickableScale({ notes, keySig, tone }) {
  const [hi, setHi] = React.useState(-1);
  return (
    <PhraseStaff keySig={keySig} ts={[4, 4]}
      phrase={notes.map((n) => ({ midi: n.midi, beats: 1 }))}
      showNames highlightIdx={hi}
      onNoteClick={(i) => { setHi(i); tone(notes[i].midi, 0.6); setTimeout(() => setHi(-1), 500); }} />
  );
}

function ValueDemo({ beats, tone }) {
  const play = () => {
    const reps = beats >= 4 ? 1 : Math.round(4 / beats);
    for (let i = 0; i < reps; i++) tone(67, beats * 0.45, i * beats * 0.5);
  };
  const count = beats === 4 ? "1 – 2 – 3 – 4" : beats === 2 ? "1 – 2  |  3 – 4"
    : beats === 1 ? "1 · 2 · 3 · 4" : "1 & 2 & 3 & 4 &";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      <button className="cta-ghost" style={{ ...S.ctaGhost, padding: "6px 14px" }} onClick={play}>♪ play</button>
      <span style={{ color: C.dim, fontFamily: "monospace", fontSize: 13 }}>{count}</span>
    </div>
  );
}

// =====================================================================
// LESSON WORKSHOP — read + write phrases in the lesson's material
// =====================================================================
function LessonWorkshop({ lesson, tone, stats, recordDojo }) {
  const [mode, setMode] = React.useState("read"); // read | write
  const key = KEYS[lesson.key];
  const pos = { lo: lesson.lo, hi: lesson.hi, label: lesson.t };

  // pool of pitches for this lesson
  const pool = React.useMemo(() => {
    if (lesson.strings) {
      const out = [];
      lesson.strings.forEach((s) => {
        for (let f = lesson.lo; f <= lesson.hi; f++) out.push(OPEN_MIDI[s] + f);
      });
      return Array.from(new Set(out)).sort((a, b) => a - b);
    }
    return notesInPosition(pos, key);
  }, [lesson]);

  return (
    <div>
      <h2 style={{ ...S.labH, fontSize: 26, marginBottom: 4 }}>{lesson.t}</h2>
      <p style={{ color: C.dim, marginBottom: 16 }}>
        Key of {key.name}{key.sf.length ? ` · ${key.sf.length}${key.acc === "#" ? " sharp" : " flat"}${key.sf.length > 1 ? "s" : ""}` : ""} ·
        Frets {lesson.lo}–{lesson.hi} · {pool.length} notes in this material
      </p>

      <div style={{ display: "flex", gap: 10, marginBottom: 18 }}>
        {[["read", "Read it (staff → fret)"], ["write", "Write it (pitch → staff)"]].map(([id, t]) => (
          <button key={id} onClick={() => setMode(id)}
            style={{ ...S.chip, padding: "9px 18px",
              background: mode === id ? C.brass : C.panel2,
              color: mode === id ? C.bg : C.ink }}>{t}</button>
        ))}
      </div>

      {mode === "read"
        ? <ReadPhrase pool={pool} pos={pos} key2={key} tone={tone} lesson={lesson} recordDojo={recordDojo} />
        : <WriteMelody pool={pool} pos={pos} key2={key} tone={tone} lesson={lesson} recordDojo={recordDojo} />}
    </div>
  );
}

// READ: a melodic phrase appears; play each note in order on the neck.
function ReadPhrase({ pool, pos, key2, tone, lesson, recordDojo }) {
  const [phrase, setPhrase] = React.useState([]);
  const [idx, setIdx] = React.useState(0);
  const [picked, setPicked] = React.useState(null);
  const [fb, setFb] = React.useState(null);
  const [tally, setTally] = React.useState({ right: 0, total: 0 });
  const startRef = React.useRef(Date.now());

  const build = React.useCallback(() => {
    const durs = [1, 1, 1, 0.5, 2];
    const arr = [];
    for (let i = 0; i < 8; i++)
      arr.push({ midi: pool[Math.floor(Math.random() * pool.length)],
        beats: durs[Math.floor(Math.random() * durs.length)] });
    setPhrase(arr); setIdx(0); setPicked(null); setFb(null);
    startRef.current = Date.now();
  }, [pool]);
  React.useEffect(() => { build(); }, [build]);

  if (!phrase.length) return null;
  const cur = phrase[idx];
  const answers = locationsFor(cur.midi, pos.lo, pos.hi);

  const pick = (loc) => {
    if (fb) return;
    const ok = answers.some((a) => a.string === loc.string && a.fret === loc.fret);
    setPicked(loc); setFb({ ok });
    const nt = { right: tally.right + (ok ? 1 : 0), total: tally.total + 1 };
    setTally(nt);
    if (ok) tone(cur.midi, 0.4);
    setTimeout(() => {
      setPicked(null); setFb(null);
      if (idx + 1 >= phrase.length) {
        const secs = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        const acc = Math.round((nt.right / nt.total) * 100);
        recordDojo(lesson.id, "read", acc, acc, Math.max(1, Math.round(secs / 60)));
        build();
      } else setIdx(idx + 1);
    }, 480);
  };

  return (
    <div style={S.dojoPanel}>
      <div style={S.runHud}>
        <span>Note {idx + 1} of {phrase.length}</span>
        <span style={{ color: C.green }}>{tally.right}/{tally.total} correct</span>
      </div>
      <div style={S.staffCard}>
        <PhraseStaff phrase={phrase} keySig={key2} ts={[4, 4]} highlightIdx={idx} />
      </div>
      <p style={{ ...S.dojoPrompt, color: fb ? (fb.ok ? C.green : C.ember) : C.ink }}>
        {fb ? (fb.ok ? "✓ Correct" : `✗ That was ${midiName(cur.midi, key2.acc === "b")}`)
          : `Play the highlighted note — find it on frets ${pos.lo}–${pos.hi}.`}
      </p>
      <MiniFretboard lo={pos.lo} hi={pos.hi} answer={answers} picked={picked}
        onPick={pick} reveal={!!fb} />
    </div>
  );
}

// WRITE: a fret/pitch is given (and heard); notate it by clicking the staff.
function WriteMelody({ pool, pos, key2, tone, lesson, recordDojo }) {
  const [target, setTarget] = React.useState(null);
  const [pickStep, setPickStep] = React.useState(null);
  const [fb, setFb] = React.useState(null);
  const [tally, setTally] = React.useState({ right: 0, total: 0 });
  const startRef = React.useRef(Date.now());

  const next = React.useCallback(() => {
    const midi = pool[Math.floor(Math.random() * pool.length)];
    const locs = locationsFor(midi, pos.lo, pos.hi);
    const loc = locs[0] || locationsFor(midi, 0, 24)[0];
    setTarget({ midi, loc }); setPickStep(null); setFb(null);
  }, [pool, pos]);
  React.useEffect(() => { next(); }, [next]);
  React.useEffect(() => { if (target) tone(target.midi, 0.55); }, [target]); // eslint-disable-line

  if (!target) return null;
  const targetStep = midiToStep(target.midi);

  const pick = (s) => {
    if (fb) return;
    const ok = s === targetStep;
    setPickStep(s); setFb({ ok });
    const nt = { right: tally.right + (ok ? 1 : 0), total: tally.total + 1 };
    setTally(nt);
    setTimeout(() => {
      if (nt.total >= 8) {
        const secs = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
        const acc = Math.round((nt.right / nt.total) * 100);
        recordDojo(lesson.id, "write", acc, acc, Math.max(1, Math.round(secs / 60)));
        setTally({ right: 0, total: 0 }); startRef.current = Date.now();
      }
      next();
    }, 700);
  };

  return (
    <div style={S.dojoPanel}>
      <div style={S.runHud}>
        <span>Notate the note you hear</span>
        <span style={{ color: C.green }}>{tally.right}/{tally.total} correct</span>
      </div>
      <p style={S.dojoPrompt}>
        Played: string {["6th (E)","5th (A)","4th (D)","3rd (G)","2nd (B)","1st (E)"][target.loc.string]},
        fret {target.loc.fret}.
        <button onClick={() => tone(target.midi, 0.55)} style={S.replayBtn}>↻ replay</button>
        {"  "}Click the staff where this note belongs.
      </p>
      <div style={S.staffCard}>
        <WriteStaff targetStep={targetStep} pickStep={pickStep} reveal={!!fb} keySig={key2} onPick={pick} />
      </div>
      {fb && (
        <p style={{ ...S.dojoPrompt, color: fb.ok ? C.green : C.ember }}>
          {fb.ok ? `✓ Correct — ${midiName(target.midi, key2.acc === "b")}`
            : `✗ It was ${midiName(target.midi, key2.acc === "b")}`}
        </p>
      )}
    </div>
  );
}

function WriteStaff({ targetStep, pickStep, reveal, keySig, onPick }) {
  const width = 700, top = 58, gap = 11;
  const lineY = (i) => top + i * gap;
  const baseStep = midiToStep(64);
  const yForStep = (s) => lineY(4) - (s - baseStep) * (gap / 2);
  const cx = width / 2;
  const lo = targetStep - 6, hi = targetStep + 6;
  const slots = [];
  for (let s = hi; s >= lo; s--) slots.push(s);
  const sharpKey = keySig.acc !== "b";
  return (
    <svg viewBox={`0 0 ${width} ${lineY(4) + 40}`} width="100%" style={{ display: "block" }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1="12" y1={lineY(i)} x2={width - 12} y2={lineY(i)} stroke="#b9a888" strokeWidth="1" />
      ))}
      <text x="14" y={lineY(4) + 4} fontSize="58" fill="#7a5b22" fontFamily="serif">&#119070;</text>
      <text x="30" y={lineY(4) + 28} fontSize="12" fill="#7a5b22" fontStyle="italic" fontFamily="serif">8</text>
      {keySig.sf.map((pc, i) => {
        const refMidi = sharpKey ? [78, 73, 80, 75, 70, 77, 72][i] : [70, 75, 68, 73, 66, 71, 64][i];
        return (
          <text key={i} x={56 + i * 9} y={yForStep(midiToStep(refMidi)) + 5} fontSize="19"
            fill="#7a5b22" fontFamily="serif">{sharpKey ? "\u266F" : "\u266D"}</text>
        );
      })}
      {slots.map((s) => {
        const y = yForStep(s);
        const isTarget = s === targetStep, isPick = s === pickStep;
        let fill = "rgba(122,91,34,0.10)";
        if (reveal && isTarget) fill = "#7fa650";
        else if (isPick) fill = isTarget ? "#7fa650" : "#d4582b";
        const show = isPick || (reveal && isTarget);
        const ledgers = [];
        if (y > lineY(4)) for (let ly = lineY(4) + gap; ly <= y + 1; ly += gap) ledgers.push(ly);
        if (y < lineY(0)) for (let ly = lineY(0) - gap; ly >= y - 1; ly -= gap) ledgers.push(ly);
        return (
          <g key={s} onClick={() => onPick(s)} style={{ cursor: "pointer" }}>
            {show && ledgers.map((ly, k) => (
              <line key={k} x1={cx - 10} y1={ly} x2={cx + 10} y2={ly} stroke="#b9a888" strokeWidth="1" />
            ))}
            <ellipse cx={cx} cy={y} rx="7.5" ry="5.6" fill={fill} stroke="#7a5b22"
              strokeWidth={show ? 1.6 : 0.5} transform={`rotate(-20 ${cx} ${y})`} />
          </g>
        );
      })}
    </svg>
  );
}


// ============================================================
// SONGBOOK — song-driven learning path
// Each unit: (1) introduces new notes with how-to-count guidance,
// (2) drills 3–4 muscle-memory exercises, (3) applies them in a real
// piece. Public-domain melodies + original riffs only. Full transport:
// play / pause, speed, loop, and a moving playhead over staff + tab so
// the learner SEES and HEARS how to play. Progresses string-by-string
// from open position out toward the 24th fret, simple songs → rock/metal.
// ============================================================

// strings: 0=low E(6th) 1=A(5th) 2=D(4th) 3=G(3rd) 4=B(2nd) 5=high e(1st)
const SB_STRINGS = ["E", "A", "D", "G", "B", "e"];
function sbMidi(str, fret) { return OPEN_MIDI[str] + fret; }
function sbName(m, flats = false) {
  const S = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const F = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  return (flats ? F : S)[m % 12] + (Math.floor(m / 12) - 1);
}

// A note token: {s: string, f: fret, b: beats}  (b in quarter-note beats)
// A rest:       {rest:true, b: beats}
// helper to build from [string,fret,beats]
const n = (s, f, b = 1) => ({ s, f, b });
const r = (b = 1) => ({ rest: true, b });
const ch = (name, notes, b = 1) => ({ chord: notes, name, b });

// ---- NOTE INTRODUCTIONS (the order new notes appear) -----------------
const NOTE_INTROS = {
  E1: { s: 5, f: 0, label: "open E (1st string)", tip: "Pluck the thinnest string open — no fingers. This is E, your home note." },
  F1: { s: 5, f: 1, label: "F (1st string, 1st fret)", tip: "Press the 1st fret of the thin E string with your index finger." },
  G1: { s: 5, f: 3, label: "G (1st string, 3rd fret)", tip: "Press the 3rd fret with your ring finger." },
  B2: { s: 4, f: 0, label: "open B (2nd string)", tip: "The second-thinnest string, played open." },
  C2: { s: 4, f: 1, label: "C (2nd string, 1st fret)", tip: "Index finger, 1st fret of the B string." },
  D2: { s: 4, f: 3, label: "D (2nd string, 3rd fret)", tip: "Ring finger, 3rd fret of the B string." },
  G3: { s: 3, f: 0, label: "open G (3rd string)", tip: "The G string, played open." },
  A3: { s: 3, f: 2, label: "A (3rd string, 2nd fret)", tip: "Middle finger, 2nd fret of the G string." },
  D4: { s: 2, f: 0, label: "open D (4th string)", tip: "The D string, played open." },
  E4: { s: 2, f: 2, label: "E (4th string, 2nd fret)", tip: "Middle finger, 2nd fret of the D string." },
  A5: { s: 1, f: 0, label: "open A (5th string)", tip: "The A string, played open." },
  E6: { s: 0, f: 0, label: "open low E (6th string)", tip: "The thickest string — your lowest note." },
  G6: { s: 0, f: 3, label: "G (6th string, 3rd fret)", tip: "Power-chord root territory." },
};

// =====================================================================
// UNITS — the song-driven curriculum
// =====================================================================
const SONGBOOK = [
  {
    id: "u1", title: "First Notes on the 1st String", level: "Absolute Beginner",
    color: C.green,
    intro: "We begin on the thinnest string with three notes — E, F, G. Count out loud “1 – 2 – 3 – 4” at a slow, steady pulse and pluck on each beat.",
    notes: ["E1", "F1", "G1"],
    exercises: [
      { t: "Open E pulse", phrase: [n(5,0,1),n(5,0,1),n(5,0,1),n(5,0,1)], goal: "Four steady quarter notes. Count 1-2-3-4." },
      { t: "E–F step", phrase: [n(5,0,1),n(5,1,1),n(5,0,1),n(5,1,1)], goal: "Alternate index on/off cleanly." },
      { t: "E–F–G climb", phrase: [n(5,0,1),n(5,1,1),n(5,3,1),r(1)], goal: "Three-note climb, rest on beat 4." },
      { t: "G–F–E descend", phrase: [n(5,3,1),n(5,1,1),n(5,0,1),r(1)], goal: "Come back down smoothly." },
    ],
    song: {
      title: "Hot Cross Buns", origin: "Traditional (public domain)", ts: [4,4], key: 0, bpm: 80,
      note: "Your first song — only E, F, G. Classic two-bar phrases.",
      phrase: [
        n(5,3,1),n(5,1,1),n(5,0,2),
        n(5,3,1),n(5,1,1),n(5,0,2),
        n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,1,0.5),n(5,1,0.5),n(5,1,0.5),n(5,1,0.5),
        n(5,3,1),n(5,1,1),n(5,0,2),
      ],
    },
  },
  {
    id: "u2", title: "Adding the 2nd String: B, C, D", level: "Beginner",
    color: C.green,
    intro: "Now the 2nd string brings B, C, D. With six notes (B C D E F G) you can play real melodies. Keep counting; hold each note its full value.",
    notes: ["B2", "C2", "D2"],
    exercises: [
      { t: "Cross-string B→E", phrase: [n(4,0,1),n(5,0,1),n(4,0,1),n(5,0,1)], goal: "Jump between strings cleanly." },
      { t: "B–C–D climb", phrase: [n(4,0,1),n(4,1,1),n(4,3,1),r(1)], goal: "Walk up the 2nd string." },
      { t: "Scale fragment", phrase: [n(4,0,1),n(4,1,1),n(4,3,1),n(5,0,1)], goal: "B-C-D-E across two strings." },
      { t: "Down and up", phrase: [n(5,0,0.5),n(4,3,0.5),n(4,1,0.5),n(4,0,0.5),n(4,1,1),n(4,3,1)], goal: "Eighth notes — count 1 & 2 &." },
    ],
    song: {
      title: "Ode to Joy", origin: "Beethoven, 1824 (public domain)", ts: [4,4], key: 0, bpm: 90,
      note: "Beethoven's theme sits perfectly on strings 1–2. A rite of passage for new readers.",
      phrase: [
        n(4,1,1),n(4,1,1),n(4,3,1),n(5,0,1),
        n(5,0,1),n(4,3,1),n(4,1,1),n(4,0,1),
        n(5,0,1),n(5,0,1),n(5,0,1),n(5,0,1),
        n(4,1,1),n(4,0,1),n(4,0,2),
        n(4,1,1),n(4,1,1),n(4,3,1),n(5,0,1),
        n(5,0,1),n(4,3,1),n(4,1,1),n(4,0,1),
        n(5,0,1),n(4,3,1),n(4,1,1),n(4,0,1),
        n(4,0,2),r(2),
      ],
    },
  },
  {
    id: "u3", title: "The Carol: Jingle Bells", level: "Beginner",
    color: C.brass,
    intro: "Same six notes, faster and bouncier. Jingle Bells is built from repeated E's — perfect for locking in rhythm. Break it into two-bar chunks and master each before joining them.",
    notes: ["E1", "F1", "G1", "B2", "C2", "D2"],
    exercises: [
      { t: "Repeated E (the 'jingle')", phrase: [n(5,0,1),n(5,0,1),n(5,0,2)], goal: "Steady repeats — the song's signature." },
      { t: "E–E–E phrase", phrase: [n(5,0,0.5),n(5,0,0.5),n(5,0,1),n(5,0,0.5),n(5,0,0.5),n(5,0,1)], goal: "Eighths into quarters." },
      { t: "D–C–B walk", phrase: [n(4,3,1),n(4,1,1),n(4,0,1),r(1)], goal: "The descending answer phrase." },
    ],
    song: {
      title: "Jingle Bells", origin: "J.L. Pierpont, 1857 (public domain)", ts: [4,4], key: 0, bpm: 100,
      note: "Probably the best-known tune you'll ever learn. The melody is mostly the open-position E.",
      phrase: [
        n(5,0,1),n(5,0,1),n(5,0,2),
        n(5,0,1),n(5,0,1),n(5,0,2),
        n(5,0,1),n(5,3,1),n(4,1,1.5),n(4,3,0.5),
        n(5,0,4),
        n(5,1,1),n(5,1,1),n(5,1,1.5),n(5,1,0.5),
        n(5,1,1),n(5,0,1),n(5,0,1),n(5,0,0.5),n(5,0,0.5),
        n(5,0,1),n(5,3,1),n(4,3,1),n(4,1,1),
        n(4,0,4),
      ],
    },
  },
  {
    id: "u4", title: "3rd & 4th Strings: G, A, D, E", level: "Beginner+",
    color: C.brass,
    intro: "Reach into the middle of the neck. Open G and A on the 3rd string, open D and E on the 4th, give you a full lower octave for folk melodies.",
    notes: ["G3", "A3", "D4", "E4"],
    exercises: [
      { t: "Open G–A", phrase: [n(3,0,1),n(3,2,1),n(3,0,1),n(3,2,1)], goal: "Middle finger control on string 3." },
      { t: "D–E lower", phrase: [n(2,0,1),n(2,2,1),n(2,0,1),n(2,2,1)], goal: "Same shape, 4th string." },
      { t: "Low scale run", phrase: [n(2,0,0.5),n(2,2,0.5),n(3,0,0.5),n(3,2,0.5),n(4,0,1),n(4,1,1)], goal: "D-E-G-A-B-C ascending." },
      { t: "Octave leap", phrase: [n(2,0,1),n(4,3,1),n(2,0,1),n(4,3,1)], goal: "Hear the same letter, octave apart." },
    ],
    song: {
      title: "Scarborough Fair", origin: "Traditional English (public domain)", ts: [3,4], key: 0, bpm: 96,
      note: "A haunting 3/4 folk melody in Dorian flavor. Count in threes: 1-2-3.",
      phrase: [
        n(2,0,1),n(2,0,1),n(3,2,1),
        n(4,0,1.5),n(3,2,0.5),n(3,0,1),
        n(3,2,1),n(2,2,1),n(2,0,1),
        n(2,0,3),
        n(4,0,1),n(4,3,1),n(5,1,1),
        n(5,0,1.5),n(4,3,0.5),n(4,1,1),
        n(4,0,1),n(3,2,1),n(4,1,1),
        n(4,0,3),
      ],
    },
  },
  {
    id: "u5", title: "Into the Bass: Riffs on Low Strings", level: "Rock Foundations",
    color: C.ember,
    intro: "Rock lives on the low strings. We use open low E and the 5th/6th strings to build driving single-note riffs. Palm-mute for punch, and feel the eighth-note groove.",
    notes: ["E6", "G6", "A5"],
    exercises: [
      { t: "Low E drive", phrase: [n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5)], goal: "Eight steady eighths — the engine of rock." },
      { t: "E–G riff", phrase: [n(0,0,1),n(0,3,1),n(0,0,1),n(0,3,1)], goal: "Root to minor third." },
      { t: "Power move", phrase: [n(0,0,0.5),n(0,0,0.5),n(0,3,1),n(0,0,0.5),n(0,0,0.5),n(1,0,1)], goal: "E and A pedal tones." },
      { t: "Gallop", phrase: [n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,0,0.5),n(0,0,0.25),n(0,0,0.25)], goal: "The metal gallop — count 1-e-&." },
    ],
    song: {
      title: "Iron Riff (original)", origin: "Original exercise riff", ts: [4,4], key: 0, bpm: 110,
      note: "An original riff in the spirit of classic hard rock — low-string single notes with a heavy pulse.",
      phrase: [
        n(0,0,0.5),n(0,0,0.5),n(0,3,0.5),n(0,5,0.5),n(0,3,1),n(0,0,1),
        n(0,0,0.5),n(0,0,0.5),n(0,3,0.5),n(0,5,0.5),n(0,6,0.5),n(0,5,0.5),n(0,3,1),
        n(1,0,0.5),n(1,0,0.5),n(1,3,0.5),n(1,5,0.5),n(1,3,1),n(1,0,1),
        n(0,0,2),r(2),
      ],
    },
  },
  {
    id: "u6", title: "Climbing the Neck: 5th–7th Position", level: "Intermediate",
    color: C.ember,
    intro: "Now we move the hand up. Reading the same letters higher on the neck builds the map of the whole fretboard. These riffs sit around the 5th–7th frets.",
    notes: ["A3", "D4", "E4"],
    exercises: [
      { t: "5th-position box", phrase: [n(1,5,0.5),n(2,5,0.5),n(2,7,0.5),n(3,5,0.5),n(3,7,1),r(1)], goal: "Minor-pentatonic shape, frets 5-7." },
      { t: "Bend-ready run", phrase: [n(3,7,0.5),n(3,5,0.5),n(2,7,0.5),n(2,5,0.5),n(1,7,1),n(1,5,1)], goal: "Descend the box." },
      { t: "Position shift", phrase: [n(2,5,1),n(2,7,1),n(2,5,1),n(2,7,1)], goal: "Two-note pivot for accuracy." },
    ],
    song: {
      title: "Pentatonic Anthem (original)", origin: "Original exercise solo", ts: [4,4], key: 0, bpm: 100,
      note: "A blues-rock lead line in the 5th-position minor pentatonic box — the home of countless solos.",
      phrase: [
        n(1,5,0.5),n(1,7,0.5),n(2,5,1),n(2,7,0.5),n(3,5,0.5),n(3,7,1),
        n(3,5,0.5),n(2,7,0.5),n(2,5,1),n(1,7,0.5),n(1,5,0.5),n(1,7,1),
        n(2,5,1),n(2,7,0.5),n(3,7,0.5),n(3,5,1),n(2,7,1),
        n(1,5,2),r(2),
      ],
    },
  },
  {
    id: "u7", title: "High Register & Shred: 9th–12th+", level: "Advanced / Metal",
    color: C.brassHi,
    intro: "The top of the neck. Fast alternate-picked lines and wide stretches around frets 9–15. Start at half speed with the loop on, and only raise the tempo when it's clean.",
    notes: ["E1", "G1"],
    exercises: [
      { t: "12th-fret octave", phrase: [n(5,12,1),n(5,12,1),n(4,13,1),n(4,13,1)], goal: "Orient at the 12th-fret octave marker." },
      { t: "Three-note-per-string", phrase: [n(5,8,0.5),n(5,10,0.5),n(5,12,0.5),n(4,9,0.5),n(4,10,0.5),n(4,12,0.5)], goal: "Shred fingering — even and fast." },
      { t: "Tremolo burst", phrase: [n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25)], goal: "Sixteenth-note picking control." },
      { t: "Wide stretch", phrase: [n(5,9,0.5),n(5,12,0.5),n(5,9,0.5),n(5,12,0.5)], goal: "Build finger independence up high." },
    ],
    song: {
      title: "Apex (original shred étude)", origin: "Original exercise solo", ts: [4,4], key: 0, bpm: 120,
      note: "An original high-register étude using three-notes-per-string runs from the 8th to 15th fret. Use the speed slider — start at 50%.",
      phrase: [
        n(5,8,0.25),n(5,10,0.25),n(5,12,0.25),n(4,9,0.25),n(4,10,0.25),n(4,12,0.25),n(3,9,0.25),n(3,11,0.25),
        n(3,12,0.25),n(3,11,0.25),n(3,9,0.25),n(4,12,0.25),n(4,10,0.25),n(4,9,0.25),n(5,12,0.25),n(5,10,0.25),
        n(5,12,0.5),n(5,15,0.5),n(5,12,0.5),n(5,15,0.5),n(5,17,1),
        n(5,15,2),r(2),
      ],
    },
  },
];

// =====================================================================
// TRANSPORT PLAYER — staff + tab with moving playhead, play/pause,
// speed, loop. Used for both exercises and songs.
// =====================================================================
// =====================================================================
// Count auto-detection — looks at the rhythm of each beat in a phrase and
// produces the right counting words below the staff. The system picks the
// finest subdivision present in each beat:
//   only quarters         -> "1 2 3 4"
//   eighths appear        -> "1 & 2 & 3 & 4 &"
//   sixteenths appear     -> "1 e & a 2 e & a ..."
//   triplets (1/3-beat)   -> "1 trip let 2 trip let ..."
// Each BEAT is detected independently, so a beat with only a quarter shows
// just "1", while a neighboring beat with sixteenths shows "2 e & a".
// Returns ALL the positions where a count word should appear within a
// phrase (in quarter-note beats from the start), with the word + whether
// it's a main beat (1,2,3,4) or a subdivision (&, e, a, trip, let).
// =====================================================================
function detectCountPattern(phrase, beatsPerMeasure) {
  // First, compute the total beats and the start time of each phrase element
  let acc = 0;
  const events = phrase.map((e) => { const start = acc; acc += e.b; return { ...e, start, end: acc }; });
  const total = acc;
  // For each beat, find the offsets (relative to beat start) of any note attacks in it
  function offsetsInBeat(beatStart) {
    const eps = 0.01;
    const out = [];
    events.forEach((ev) => {
      if (ev.rest) return;
      const local = ev.start - beatStart;
      if (local < -eps || local >= 1 - eps) return;
      out.push(Math.max(0, local));
    });
    return out;
  }
  // Does ANY offset require sixteenth resolution (1/4 or 3/4 within the beat)?
  function needsSixteenth(offsets) {
    const eps = 0.02;
    return offsets.some((o) => Math.abs(o - 0.25) < eps || Math.abs(o - 0.75) < eps);
  }
  // Does any offset require triplet resolution (1/3 or 2/3)?
  function needsTriplet(offsets) {
    const eps = 0.02;
    return offsets.some((o) => Math.abs(o - 1/3) < eps || Math.abs(o - 2/3) < eps);
  }
  // Does any offset require eighth resolution (0.5)?
  function needsEighth(offsets) {
    const eps = 0.02;
    return offsets.some((o) => Math.abs(o - 0.5) < eps);
  }
  const totalBeats = Math.ceil(total);
  const labels = []; // {at, word, main}
  for (let b = 0; b < totalBeats; b++) {
    const mainWord = String((b % beatsPerMeasure % 4) + 1);
    const offs = offsetsInBeat(b);
    let pattern;
    if (needsSixteenth(offs)) pattern = "sixteenth";
    else if (needsTriplet(offs)) pattern = "triplet";
    else if (needsEighth(offs)) pattern = "eighth";
    else pattern = "quarter";
    if (pattern === "quarter") {
      labels.push({ at: b, word: mainWord, main: true });
    } else if (pattern === "eighth") {
      labels.push({ at: b, word: mainWord, main: true });
      labels.push({ at: b + 0.5, word: "&", main: false });
    } else if (pattern === "triplet") {
      labels.push({ at: b, word: mainWord, main: true });
      labels.push({ at: b + 1/3, word: "trip", main: false });
      labels.push({ at: b + 2/3, word: "let", main: false });
    } else if (pattern === "sixteenth") {
      labels.push({ at: b, word: mainWord, main: true });
      labels.push({ at: b + 0.25, word: "e", main: false });
      labels.push({ at: b + 0.5, word: "&", main: false });
      labels.push({ at: b + 0.75, word: "a", main: false });
    }
  }
  return labels;
}

// What count "patterns" does this phrase use? Returns set of pattern keys.
function patternsInPhrase(phrase) {
  const eps = 0.01;
  const pats = new Set();
  let acc = 0;
  let anyEighth = false, anyTriplet = false, anySixteenth = false;
  phrase.forEach((e) => {
    const start = acc;
    acc += e.b;
    if (e.rest) return;
    const local = start - Math.floor(start);
    if (Math.abs(local - 1/3) < eps || Math.abs(local - 2/3) < eps) anyTriplet = true;
    else {
      const slot4 = local * 4;
      if (Math.abs(slot4 - Math.round(slot4)) < eps) {
        const r = Math.round(slot4);
        if (r === 1 || r === 3) anySixteenth = true;
        else if (r === 2) anyEighth = true;
      }
    }
  });
  pats.add("quarter");
  if (anyEighth) pats.add("eighth");
  if (anySixteenth) pats.add("sixteenth");
  if (anyTriplet) pats.add("triplet");
  return pats;
}

// =====================================================================
// Global playback registry — only ONE player can be active at a time.
// Components register a stop() callback; new starts call all others' stop.
// =====================================================================
const PLAYBACK = { active: null };
function registerActivePlayer(stopFn) {
  if (PLAYBACK.active && PLAYBACK.active !== stopFn) {
    try { PLAYBACK.active(); } catch (e) {}
  }
  PLAYBACK.active = stopFn;
}
function unregisterActivePlayer(stopFn) {
  if (PLAYBACK.active === stopFn) PLAYBACK.active = null;
}

function TransportPlayer({ phrase, ts = [4, 4], keyIdx = 0, bpm = 90, tone, compact,
  fingerPos = null, showFingers = false, tip = null, showCountsDefault = false }) {
  const [playing, setPlaying] = React.useState(false);
  const [speed, setSpeed] = React.useState(1);
  const [loop, setLoop] = React.useState(true);
  const [activeIdx, setActiveIdx] = React.useState(-1);
  const [startFromIdx, setStartFromIdx] = React.useState(0); // seek/resume position
  const [inst, setInst] = React.useState(GUITAR.instrument);
  const isMobile = useIsMobile();
  const [showCounts, setShowCounts] = React.useState(showCountsDefault);
  const [metronome, setMetronome] = React.useState(false);
  const [zoom, setZoom] = React.useState(1);
  const [showPitch, setShowPitch] = React.useState(false);
  const [showNoteName, setShowNoteName] = React.useState(false);
  const [barsPerLine, setBarsPerLine] = React.useState(() =>
    typeof window !== "undefined" && window.innerWidth < MOBILE_BREAKPOINT ? 2 : 4);
  const [showTab, setShowTab] = React.useState(true);
  const [showFretIndicator, setShowFretIndicator] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const timeouts = React.useRef([]);
  const containerRef = React.useRef(null);
  const scrollContainerRef = React.useRef(null);
  const key = KEYS[keyIdx];

  const totalBeats = phrase.reduce((a, e) => a + e.b, 0);
  const beatSec = 60 / (bpm * speed);
  const beatsPerMeasure = ts[0] * (4 / ts[1]);

  // Pause: keep activeIdx so we know where we are. Stop: hard reset to start.
  const pause = React.useCallback(() => {
    timeouts.current.forEach(clearTimeout);
    timeouts.current = [];
    setPlaying(false);
    // Preserve activeIdx + use it as the next start point
    setStartFromIdx((cur) => (activeIdx >= 0 ? activeIdx : cur));
    unregisterActivePlayer(pause);
  }, [activeIdx]);

  const stop = React.useCallback(() => {
    timeouts.current.forEach(clearTimeout);
    timeouts.current = [];
    setPlaying(false);
    setActiveIdx(-1);
    setStartFromIdx(0);
    unregisterActivePlayer(stop);
  }, []);

  const start = React.useCallback((fromIdx) => {
    timeouts.current.forEach(clearTimeout);
    timeouts.current = [];
    setPlaying(true);
    registerActivePlayer(pause);
    const idx0 = Math.max(0, Math.min(phrase.length - 1, fromIdx != null ? fromIdx : startFromIdx));

    // Compute starting beat offset
    let acc = 0;
    for (let i = 0; i < idx0; i++) acc += phrase[i].b;
    const startBeat = acc;

    // Schedule notes from idx0 onward
    acc = 0;
    for (let i = idx0; i < phrase.length; i++) {
      const e = phrase[i];
      const at = acc * beatSec * 1000;
      timeouts.current.push(setTimeout(() => {
        setActiveIdx(i);
        if (!e.rest && tone) {
          if (e.chord && Array.isArray(e.chord)) {
            e.chord.forEach((cn, k) => {
              tone(sbMidi(cn.s, cn.f), Math.min(e.b * beatSec * 0.9, 1.6), k * 0.012, inst);
            });
          } else {
            tone(sbMidi(e.s, e.f), Math.min(e.b * beatSec * 0.9, 1.6), 0, inst);
          }
        }
      }, at));
      acc += e.b;
    }

    const remainingBeats = totalBeats - startBeat;
    const endAt = remainingBeats * beatSec * 1000;

    // Schedule metronome ticks across the remaining range
    if (metronome && tone) {
      // Tick at beat positions from startBeat to totalBeats
      const firstBeat = Math.ceil(startBeat - 0.001);
      const lastBeat = Math.floor(totalBeats - 0.001);
      for (let bt = firstBeat; bt <= lastBeat; bt++) {
        const t = (bt - startBeat) * beatSec * 1000;
        if (t < 0) continue;
        const isOne = (bt % beatsPerMeasure) === 0;
        timeouts.current.push(setTimeout(() => {
          tone(isOne ? 88 : 84, 0.05, 0, "electric");
        }, t));
      }
    }

    timeouts.current.push(setTimeout(() => {
      setActiveIdx(-1);
      if (loop) {
        setStartFromIdx(0);
        start(0);
      } else {
        setPlaying(false);
        setStartFromIdx(0);
        unregisterActivePlayer(pause);
      }
    }, endAt));
  }, [phrase, beatSec, totalBeats, loop, tone, inst, pause, metronome, beatsPerMeasure, startFromIdx]);

  // Click on a note to seek to it (and play from there if currently playing)
  const seekTo = React.useCallback((idx) => {
    const wasPlaying = playing;
    timeouts.current.forEach(clearTimeout);
    timeouts.current = [];
    setActiveIdx(idx);
    setStartFromIdx(idx);
    if (wasPlaying) {
      // Restart from new position
      setTimeout(() => start(idx), 0);
    }
  }, [playing, start]);

  React.useEffect(() => () => stop(), []); // eslint-disable-line
  React.useEffect(() => { if (playing) start(activeIdx >= 0 ? activeIdx : startFromIdx); /* eslint-disable-next-line */ }, [speed, metronome]);
  // BUG FIX: when the phrase reference changes (e.g. switching exercises),
  // immediately stop any in-flight playback so the old one can't keep going
  // beneath the newly-rendered notation.
  const prevPhraseRef = React.useRef(phrase);
  React.useEffect(() => {
    if (prevPhraseRef.current !== phrase) {
      stop();
      prevPhraseRef.current = phrase;
    }
  }, [phrase, stop]);

  // Auto-scroll: center the active note both horizontally and vertically.
  // For multi-line layout the active note is in one of several stacked
  // staff systems — find it in the DOM and scroll into the center of the viewport.
  React.useEffect(() => {
    if (activeIdx < 0 || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;

    // Find the active <g> by its data-active marker (added inside TabStaff).
    // Fallback: estimate position from beat progress.
    const activeEl = container.querySelector('[data-active="1"]');
    if (activeEl) {
      const containerRect = container.getBoundingClientRect();
      const elRect = activeEl.getBoundingClientRect();
      // Centered position: element center - container center
      const targetX = container.scrollLeft + (elRect.left - containerRect.left)
        - (containerRect.width / 2) + (elRect.width / 2);
      const targetY = container.scrollTop + (elRect.top - containerRect.top)
        - (containerRect.height / 2) + (elRect.height / 2);
      container.scrollTo({
        left: Math.max(0, targetX),
        top: Math.max(0, targetY),
        behavior: "smooth",
      });
    }
  }, [activeIdx]);

  const toggle = () => (playing ? pause() : start());

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el);
      setFullscreen(true);
    } else {
      (document.exitFullscreen || document.webkitExitFullscreen || (() => {})).call(document);
      setFullscreen(false);
    }
  };
  React.useEffect(() => {
    const h = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);

  return (
    <div ref={containerRef} style={{
      background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14,
      padding: fullscreen ? 32 : (compact ? 12 : 18),
      ...(fullscreen ? { width: "100vw", height: "100vh", display: "flex",
        flexDirection: "column", justifyContent: "center" } : {})
    }}>
      <div ref={scrollContainerRef} style={{ background: "#f6efe0", borderRadius: 10, padding: "8px 10px",
        marginBottom: 10, flex: fullscreen ? 1 : "none",
        overflowX: zoom > 1 ? "auto" : "hidden", overflowY: "auto",
        maxHeight: fullscreen ? "none" : 460 }}>
        <MultiLineStaff phrase={phrase} keySig={key} ts={ts} activeIdx={activeIdx}
          fingerPos={fingerPos} showFingers={showFingers} large={fullscreen}
          showCounts={showCounts} zoom={zoom} showPitch={showPitch}
          showNoteName={showNoteName} barsPerLine={barsPerLine} showTab={showTab}
          onNoteClick={seekTo} />
      </div>

      {showFretIndicator && (
        <FretIndicator activeEntry={activeIdx >= 0 ? phrase[activeIdx] : null} />
      )}

      {/* Transport controls — primary (always visible) */}
      <div style={{ display: "flex", alignItems: "center", gap: isMobile ? 8 : 10, flexWrap: "wrap" }}>
        <button onClick={toggle}
          style={{ ...S.cta, minWidth: isMobile ? 100 : 96,
            padding: isMobile ? "14px 18px" : undefined,
            fontSize: isMobile ? 16 : undefined }}>
          {playing ? "❚❚ Pause" : "▶ Play"}
        </button>
        <button onClick={stop}
          style={{ ...S.ctaGhost,
            padding: isMobile ? "12px 16px" : "10px 16px",
            fontSize: isMobile ? 15 : undefined }}>
          ■ Stop
        </button>
        <label style={{ display: "flex", alignItems: "center", gap: 8, color: C.dim, fontSize: 13,
          flex: isMobile ? 1 : "none", minWidth: isMobile ? 0 : "auto" }}>
          <span>Speed</span>
          <input type="range" min="0.25" max="1.25" step="0.05" value={speed}
            onChange={(e) => setSpeed(+e.target.value)}
            style={{ width: isMobile ? "100%" : 100, flex: isMobile ? 1 : "none" }} />
          <span style={{ color: C.brassHi, width: 42, fontVariantNumeric: "tabular-nums" }}>
            {Math.round(speed * 100)}%
          </span>
        </label>
        {isMobile && (
          <button onClick={() => setSettingsOpen(!settingsOpen)}
            style={{ ...S.ctaGhost, padding: "12px 14px", fontSize: 14,
              background: settingsOpen ? C.panel2 : "transparent" }}>
            {settingsOpen ? "✕ Close" : "⚙ Settings"}
          </button>
        )}
        {!isMobile && (
          <>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              <span>Loop</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13 }}>
              <span>Tone</span>
              <select value={inst} onChange={(e) => { setInst(e.target.value); GUITAR.instrument = e.target.value; }}
                style={{ ...S.select, minWidth: 0, padding: "6px 8px", fontSize: 13 }}>
                {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={showCounts} onChange={(e) => setShowCounts(e.target.checked)} />
              <span>Show counts</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, color: C.dim, fontSize: 13 }}>
              <span>Zoom</span>
              <input type="range" min="1" max="3" step="0.25" value={zoom}
                onChange={(e) => setZoom(+e.target.value)} style={{ width: 90 }} />
              <span style={{ color: C.brassHi, width: 36, fontVariantNumeric: "tabular-nums" }}>
                {Math.round(zoom * 100)}%
              </span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)} />
              <span>🎵 Metronome</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={showPitch} onChange={(e) => {
                setShowPitch(e.target.checked); if (e.target.checked) setShowNoteName(false);
              }} />
              <span>🎼 Pitch (B4, C#5)</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={showNoteName} onChange={(e) => {
                setShowNoteName(e.target.checked); if (e.target.checked) setShowPitch(false);
              }} />
              <span>🔤 Note names</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={showTab} onChange={(e) => setShowTab(e.target.checked)} />
              <span>📋 Show tab</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={showFretIndicator}
                onChange={(e) => setShowFretIndicator(e.target.checked)} />
              <span>🎸 Fret indicator</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 6, color: C.dim, fontSize: 13 }}>
              <span>Bars/line</span>
              <select value={barsPerLine} onChange={(e) => setBarsPerLine(+e.target.value)}
                style={{ ...S.select, minWidth: 0, padding: "6px 8px", fontSize: 13 }}>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4</option>
                <option value="6">6</option>
                <option value="999">All on one line</option>
              </select>
            </label>
            <button onClick={toggleFullscreen} style={{ ...S.ctaGhost, padding: "8px 12px", fontSize: 13 }}>
              {fullscreen ? "⤓ Exit" : "⛶ Fullscreen"}
            </button>
          </>
        )}
        <span style={{ color: C.dim, fontSize: 13, marginLeft: isMobile ? 0 : "auto",
          width: isMobile ? "100%" : "auto", textAlign: isMobile ? "center" : "left",
          marginTop: isMobile ? 4 : 0 }}>
          {bpm} BPM · {ts[0]}/{ts[1]}
        </span>
      </div>

      {/* Mobile settings drawer */}
      {isMobile && settingsOpen && (
        <div style={{
          marginTop: 10, padding: 14, background: C.panel2,
          border: `1px solid ${C.line}`, borderRadius: 10,
          display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12,
        }}>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)}
              style={mobileCheckbox} />
            <span>Loop</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={metronome} onChange={(e) => setMetronome(e.target.checked)}
              style={mobileCheckbox} />
            <span>🎵 Metronome</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={showCounts} onChange={(e) => setShowCounts(e.target.checked)}
              style={mobileCheckbox} />
            <span>Show counts</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={showTab} onChange={(e) => setShowTab(e.target.checked)}
              style={mobileCheckbox} />
            <span>📋 Show tab</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={showPitch} onChange={(e) => {
              setShowPitch(e.target.checked); if (e.target.checked) setShowNoteName(false);
            }} style={mobileCheckbox} />
            <span>🎼 Pitch</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={showNoteName} onChange={(e) => {
              setShowNoteName(e.target.checked); if (e.target.checked) setShowPitch(false);
            }} style={mobileCheckbox} />
            <span>🔤 Note names</span>
          </label>
          <label style={mobileSettingLbl}>
            <input type="checkbox" checked={showFretIndicator}
              onChange={(e) => setShowFretIndicator(e.target.checked)} style={mobileCheckbox} />
            <span>🎸 Fret indicator</span>
          </label>
          <button onClick={toggleFullscreen}
            style={{ ...S.ctaGhost, padding: "10px 12px", fontSize: 14 }}>
            {fullscreen ? "⤓ Exit fullscreen" : "⛶ Fullscreen"}
          </button>
          <label style={{ ...mobileSettingLbl, gridColumn: "1 / -1", flexDirection: "column",
            alignItems: "stretch", gap: 6 }}>
            <span>Zoom: {Math.round(zoom * 100)}%</span>
            <input type="range" min="1" max="3" step="0.25" value={zoom}
              onChange={(e) => setZoom(+e.target.value)} style={{ width: "100%" }} />
          </label>
          <label style={{ ...mobileSettingLbl, gridColumn: "1 / -1" }}>
            <span>Tone</span>
            <select value={inst} onChange={(e) => { setInst(e.target.value); GUITAR.instrument = e.target.value; }}
              style={{ ...S.select, flex: 1, padding: "10px", fontSize: 14 }}>
              {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </label>
          <label style={{ ...mobileSettingLbl, gridColumn: "1 / -1" }}>
            <span>Bars/line</span>
            <select value={barsPerLine} onChange={(e) => setBarsPerLine(+e.target.value)}
              style={{ ...S.select, flex: 1, padding: "10px", fontSize: 14 }}>
              <option value="1">1 (very large)</option>
              <option value="2">2 (recommended)</option>
              <option value="3">3</option>
              <option value="4">4</option>
              <option value="6">6</option>
              <option value="999">All on one line</option>
            </select>
          </label>
        </div>
      )}

      {/* Color legend so the user knows what every number/symbol means */}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10,
        padding: "8px 12px", background: "#1a140f", borderRadius: 8,
        border: `1px solid ${C.line}`, fontSize: 11.5 }}>
        <span style={{ color: C.dim, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase" }}>Legend</span>
        {showFingers && (
          <LegendItem color="#9b7fb8" label="Fingering" hint="left-hand finger (1–4) above staff" />
        )}
        {showCounts && (
          <LegendItem color="#7a5b22" label="Count" hint="beat numbers / subdivisions below tab" />
        )}
        {showTab && (
          <LegendItem color="#241c12" bg="#f6efe0" label="Tab fret #" hint="which fret to press" />
        )}
        {showPitch && (
          <LegendItem color="#5b8aa6" label="Pitch" hint="note letter + octave (e.g. B4)" />
        )}
        {showNoteName && (
          <LegendItem color="#4d8c5b" label="Note name" hint="just the letter" />
        )}
        <LegendItem color="#d4582b" label="Playing now" hint="highlighted on every layer as it sounds" />
        <span style={{ color: C.dim, fontStyle: "italic", marginLeft: "auto" }}>
          tip: click any note to seek there
        </span>
      </div>

      {tip && !fullscreen && (
        <div style={{ ...S.tutCallout, marginTop: 12, fontSize: 13 }}>
          <b style={{ color: C.brassHi }}>💡 Approach tip:</b> {tip}
        </div>
      )}
    </div>
  );
}

const mobileSettingLbl = {
  display: "flex", alignItems: "center", gap: 10, color: C.ink, fontSize: 14,
  cursor: "pointer", padding: "8px 10px", background: C.panel,
  borderRadius: 8, border: `1px solid ${C.line}`,
};
const mobileCheckbox = {
  width: 20, height: 20, accentColor: "#e8b85a", cursor: "pointer",
};

function LegendItem({ color, bg, label, hint }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
      <span style={{
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        minWidth: 18, height: 16, padding: "0 5px", borderRadius: 3,
        background: bg || color, color: bg ? color : "#fff", fontWeight: 700, fontSize: 10,
      }}>{label.split(" ")[0]}</span>
      <span style={{ color: C.ink, fontWeight: 600 }}>{label}</span>
      <span style={{ color: C.dim }}>— {hint}</span>
    </span>
  );
}

// Combined staff (top) + tab (bottom) with synchronized playhead.
// Split a phrase into chunks of N measures (whole bars) so each chunk can
// render as its own staff "system". Used to break long pieces into multiple
// lines instead of one giant horizontal scroll.
function splitPhraseByBars(phrase, beatsPerMeasure, barsPerChunk) {
  const chunkBeats = beatsPerMeasure * barsPerChunk;
  const chunks = [];
  let cur = [], accBeats = 0;
  // Track the offset of each note so the active highlight maps correctly.
  let globalIdx = 0;
  const offsets = []; // chunk index per phrase entry
  phrase.forEach((e) => {
    if (accBeats + e.b > chunkBeats + 0.001 && cur.length > 0) {
      // Note crosses a chunk boundary — try to split if it's a rest, else just emit
      // (full-note splitting is complex; we keep notes whole and let the chunk be slightly longer)
      chunks.push({ items: cur, idxOffset: globalIdx - cur.length });
      cur = [];
      accBeats = 0;
    }
    cur.push(e);
    accBeats += e.b;
    offsets.push({ chunkIdx: chunks.length, entryIdx: cur.length - 1 });
    globalIdx++;
    if (accBeats >= chunkBeats - 0.001) {
      chunks.push({ items: cur, idxOffset: globalIdx - cur.length });
      cur = [];
      accBeats = 0;
    }
  });
  if (cur.length) chunks.push({ items: cur, idxOffset: globalIdx - cur.length });
  return { chunks, offsets };
}

// =====================================================================
// FretIndicator — small fretboard widget that lights up the currently
// playing note's location. Toggle-controlled in the player.
// =====================================================================
function FretIndicator({ activeEntry }) {
  // activeEntry is the current phrase token (or null). Resolves to a list of
  // (string, fret) cells to highlight. Chords highlight every chord tone.
  const cells = [];
  if (activeEntry && !activeEntry.rest) {
    if (activeEntry.chord && Array.isArray(activeEntry.chord)) {
      activeEntry.chord.forEach((cn) => cells.push({ s: cn.s, f: cn.f }));
    } else {
      cells.push({ s: activeEntry.s, f: activeEntry.f });
    }
  }
  // Pick a fret window centered on the active fret(s)
  let lo = 0, hi = 12;
  if (cells.length) {
    const frets = cells.map((c) => c.f);
    const minF = Math.min(...frets);
    const maxF = Math.max(...frets);
    lo = Math.max(0, minF - 2);
    hi = Math.min(24, Math.max(maxF + 2, lo + 6));
  }
  const frets = [];
  for (let f = lo; f <= hi; f++) frets.push(f);
  const cellSet = new Set(cells.map((c) => `${c.s}:${c.f}`));
  const stringLabels = ["E", "A", "D", "G", "B", "e"];
  // Note names for the active cells (for the title line)
  const noteLine = cells.length
    ? cells.map((c) => sbName(sbMidi(c.s, c.f))).join(" · ")
    : "—";
  return (
    <div style={{ background: "#171310", border: "1px solid #3a2f24", borderRadius: 8,
      padding: "6px 10px", marginTop: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline",
        marginBottom: 4 }}>
        <span style={{ color: "#a99878", fontSize: 9, letterSpacing: 1.5, textTransform: "uppercase" }}>
          Now playing
        </span>
        <span style={{ color: "#e8b85a", fontFamily: FONT_DISPLAY, fontSize: 13, fontWeight: 600 }}>
          {noteLine}
        </span>
      </div>
      <div style={{ overflowX: "auto" }}>
        <div style={{ display: "inline-block", minWidth: frets.length * 20 + 22 }}>
          {[5, 4, 3, 2, 1, 0].map((str) => (
            <div key={str} style={{ display: "flex", alignItems: "center", height: 13 }}>
              <div style={{ width: 18, textAlign: "right", color: "#a99878", fontSize: 9,
                paddingRight: 3, flexShrink: 0 }}>{stringLabels[str]}</div>
              {frets.map((f) => {
                const lit = cellSet.has(`${str}:${f}`);
                return (
                  <div key={f} style={{
                    width: 20, height: 12, flexShrink: 0,
                    borderLeft: f === 0 ? "2px solid #e8b85a" : "1px solid #2a2118",
                    borderRight: "1px solid #2a2118",
                    background: "linear-gradient(180deg,#2a2118,#1d160f)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {lit && (
                      <div style={{ width: 9, height: 9, borderRadius: 5,
                        background: "#d4582b",
                        boxShadow: "0 0 6px #d4582b, 0 0 1px #fff inset",
                      }} />
                    )}
                  </div>
                );
              })}
            </div>
          ))}
          <div style={{ display: "flex", marginTop: 1 }}>
            <div style={{ width: 18, flexShrink: 0 }} />
            {frets.map((f) => (
              <div key={f} style={{ width: 20, textAlign: "center", color: "#a99878",
                fontSize: 8, flexShrink: 0 }}>
                {[0, 3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f) ? f : ""}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function MultiLineStaff({ phrase, keySig, ts, activeIdx, fingerPos, showFingers,
  large, showCounts, zoom, showPitch, showNoteName, barsPerLine, showTab = true, onNoteClick }) {
  const beatsPerMeasure = ts[0] * (4 / ts[1]);
  const { chunks, offsets } = React.useMemo(
    () => splitPhraseByBars(phrase, beatsPerMeasure, barsPerLine),
    [phrase, beatsPerMeasure, barsPerLine]
  );
  // Map active global index -> (chunkIdx, localIdx)
  let activeChunk = -1, activeLocal = -1;
  if (activeIdx >= 0 && activeIdx < offsets.length) {
    activeChunk = offsets[activeIdx].chunkIdx;
    activeLocal = offsets[activeIdx].entryIdx;
  }
  // Reverse lookup: chunkIdx -> first global index in that chunk
  const chunkStarts = React.useMemo(() => {
    const starts = [];
    let s = 0;
    chunks.forEach((c) => { starts.push(s); s += c.items.length; });
    return starts;
  }, [chunks]);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {chunks.map((chunk, ci) => (
        <div key={ci}>
          <TabStaff
            phrase={chunk.items}
            keySig={keySig}
            ts={ts}
            activeIdx={ci === activeChunk ? activeLocal : -1}
            fingerPos={fingerPos}
            showFingers={showFingers}
            large={large}
            showCounts={showCounts}
            zoom={zoom}
            showPitch={showPitch}
            showNoteName={showNoteName}
            barsPerLine={barsPerLine}
            isChunk={true}
            chunkInfo={{ index: ci, total: chunks.length, firstBar: ci * barsPerLine + 1 }}
            showTab={showTab}
            onNoteClick={onNoteClick
              ? (localIdx) => onNoteClick(chunkStarts[ci] + localIdx)
              : undefined}
          />
        </div>
      ))}
    </div>
  );
}

function TabStaff({ phrase, keySig, ts, activeIdx, fingerPos = null, showFingers = false, large = false,
  showCounts = false, zoom = 1, showPitch = false, showNoteName = false, barsPerLine = 4,
  isChunk = false, chunkInfo = null, showTab = true, onNoteClick }) {
  const baseWidth = large ? 1400 : 720;
  // Auto-widen for crowded phrases: ensure ~60px per beat minimum
  const totalBeatsForWidth = phrase.reduce((a, e) => a + e.b, 0) || 1;
  const naturalWidth = Math.max(baseWidth, totalBeatsForWidth * (large ? 80 : 60));
  const width = naturalWidth * zoom;
  const staffTop = 26, gap = large ? 14 : 10;
  const lineY = (i) => staffTop + i * gap;
  const baseStep = midiToStep(64);
  const yFor = (midi) => lineY(4) - (midiToStep(midi) - baseStep) * (gap / 2);

  // Compute the LOWEST y reached by any notehead in this phrase, including
  // its downward stem (low notes on the staff stem upward, but very low
  // notes still have a notehead well below the staff). This avoids over-
  // reserving space for phrases that don't actually need it, and prevents
  // the overlap when a single low note exists.
  const stemDownLen = large ? 26 : 20;
  let lowestNoteY = lineY(4); // start at bottom staff line
  phrase.forEach((e) => {
    if (e.rest) return;
    const notes = e.chord && Array.isArray(e.chord) ? e.chord : [e];
    notes.forEach((n) => {
      const my = yFor(sbMidi(n.s, n.f));
      // Notes below middle line use downward stem; notes above use upward
      // For low notes (below the staff), the notehead itself is what's lowest
      const lowest = my + (large ? 8 : 6); // notehead radius + a hair
      if (lowest > lowestNoteY) lowestNoteY = lowest;
    });
  });
  // Reserve space for pitch/name labels (which sit below the notehead)
  const labelSpace = (showPitch || showNoteName) ? (large ? 22 : 18) : 0;
  // Minimum gap below the staff bottom line; expanded by lowestNoteY overhang
  const minStaffPad = large ? 28 : 22;
  const tabTop = Math.max(lineY(4) + minStaffPad, lowestNoteY + 8) + labelSpace;
  // Slightly smaller tab row height to take less vertical space overall
  const tabRowH = large ? 13 : 9;
  const tabY = (str) => tabTop + (5 - str) * tabRowH; // string 5 (high e) on top
  const sharpKey = keySig.acc !== "b";

  const contentX = large ? 110 : 92;
  const total = phrase.reduce((a, e) => a + e.b, 0) || 1;
  const pxPerBeat = (width - contentX - 16) / total;
  const beatsPerMeasure = ts[0] * (4 / ts[1]);

  let x = contentX, beatAcc = 0;
  const els = [], bars = [];
  // helper: render one notehead at (s,f) at position (cx, beats=e.b, active, key=k)
  const renderNote = (sIdx, fIdx, cx, beatsVal, active, kkey, localIdx) => {
    const midi = sbMidi(sIdx, fIdx);
    const cy = yFor(midi);
    const filled = beatsVal <= 1;
    const col = active ? "#d4582b" : "#241c12";
    const ledgers = [];
    if (cy > lineY(4)) for (let ly = lineY(4) + gap; ly <= cy + 1; ly += gap) ledgers.push(ly);
    if (cy < lineY(0)) for (let ly = lineY(0) - gap; ly >= cy - 1; ly -= gap) ledgers.push(ly);
    const pc = midi % 12;
    const needAcc = (PC_IS_SHARP[pc] || false) && !keySig.sf.includes(pc);
    const rx = large ? 8 : 5.6, ry = large ? 6 : 4.3;
    const stemLen = large ? 32 : 24, stemOff = large ? 7 : 5;
    const fs = large ? 15 : 10;
    const tabBoxW = large ? 18 : 14, tabBoxH = large ? 16 : 12;
    // Pitch label (e.g. "B4" or "C#5") with octave subscript
    const fullName = sbName(midi); // e.g. "C#5"
    const letterPart = fullName.replace(/\d+$/, "");
    const octavePart = fullName.match(/\d+$/)?.[0] || "";
    return (
      <g key={kkey} data-active={active ? "1" : "0"}
        style={onNoteClick ? { cursor: "pointer" } : undefined}
        onClick={onNoteClick && localIdx != null ? () => onNoteClick(localIdx) : undefined}>
        {ledgers.map((ly, ki) => (
          <line key={ki} x1={cx - 8} y1={ly} x2={cx + 8} y2={ly} stroke="#b9a888" strokeWidth="1" />
        ))}
        {needAcc && <text x={cx - (large ? 20 : 15)} y={cy + 4} fontSize={large ? 22 : 15} fill={col} fontFamily="serif">{sharpKey ? "\u266F" : "\u266D"}</text>}
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={filled ? col : "none"} stroke={col} strokeWidth="1.4"
          transform={`rotate(-20 ${cx} ${cy})`} />
        {beatsVal < 4 && <line x1={cx + stemOff} y1={cy} x2={cx + stemOff} y2={cy - stemLen} stroke={col} strokeWidth="1.3" />}
        {beatsVal <= 0.5 && <path d={`M ${cx + stemOff} ${cy - stemLen} q 7 4 6 12`} fill="none" stroke={col} strokeWidth="1.3" />}
        {showFingers && fingerPos != null && (
          <text x={cx} y={lineY(0) - 7} textAnchor="middle" fontSize={large ? 14 : 11}
            fontFamily="'Outfit',sans-serif" fontWeight="700"
            fill={active ? "#d4582b" : "#9b7fb8"}>
            {fingerFor(fIdx, fingerPos)}
          </text>
        )}
        {/* Pitch label (e.g. B4) just below the notehead */}
        {showPitch && (
          <text x={cx} y={Math.max(cy + 24, lineY(4) + 16)} textAnchor="middle" fontSize={large ? 13 : 10}
            fontFamily="'Outfit',sans-serif" fontWeight="600"
            fill={active ? "#d4582b" : "#5b8aa6"}>
            {letterPart}<tspan fontSize={large ? 9 : 7} dy="2">{octavePart}</tspan>
          </text>
        )}
        {/* Plain note name (without octave) below pitch label */}
        {showNoteName && !showPitch && (
          <text x={cx} y={Math.max(cy + 24, lineY(4) + 16)} textAnchor="middle" fontSize={large ? 13 : 10}
            fontFamily="'Outfit',sans-serif" fontWeight="600"
            fill={active ? "#d4582b" : "#4d8c5b"}>
            {letterPart}
          </text>
        )}
        {showTab && (
          <>
            <rect x={cx - tabBoxW / 2} y={tabY(sIdx) - tabBoxH / 2} width={tabBoxW} height={tabBoxH} rx="3"
              fill={active ? "#d4582b" : "#f6efe0"} />
            <text x={cx} y={tabY(sIdx) + (large ? 5 : 3.5)} textAnchor="middle" fontSize={fs}
              fontFamily="'Outfit',sans-serif" fontWeight="600"
              fill={active ? "#fff" : "#241c12"}>{fIdx}</text>
          </>
        )}
      </g>
    );
  };

  phrase.forEach((e, i) => {
    const w = e.b * pxPerBeat;
    const cx = x + w / 2;
    const active = i === activeIdx;
    if (e.rest) {
      els.push(
        <g key={`r${i}`}>
          <text x={cx - 4} y={lineY(2) + 5} fontSize={large ? 26 : 18} fill="#241c12" fontFamily="serif">{"\u{1D13D}"}</text>
        </g>
      );
    } else if (e.chord && Array.isArray(e.chord)) {
      // render all chord tones at the same x
      e.chord.forEach((cn, k) => {
        els.push(renderNote(cn.s, cn.f, cx, e.b, active, `n${i}-${k}`, i));
      });
      // chord label
      if (e.name) {
        els.push(
          <text key={`cn${i}`} x={cx} y={lineY(0) - (showFingers ? 22 : 8)} textAnchor="middle"
            fontSize={large ? 18 : 13} fontFamily="'Outfit',sans-serif" fontWeight="700"
            fill={active ? "#d4582b" : "#7a5b22"}>{e.name}</text>
        );
      }
    } else {
      els.push(renderNote(e.s, e.f, cx, e.b, active, `n${i}`, i));
    }
    x += w;
    beatAcc += e.b;
    if (beatAcc >= beatsPerMeasure - 0.001) {
      bars.push(x); beatAcc = 0;
    }
  });

  // playhead x
  let headX = contentX;
  if (activeIdx >= 0) {
    let acc = 0;
    for (let k = 0; k < activeIdx; k++) acc += phrase[k].b;
    headX = contentX + acc * pxPerBeat;
  }

  // Auto-detected count row: subdivisions inferred per beat from the rhythm
  let countLabels = [];
  if (showCounts) {
    const detected = detectCountPattern(phrase, beatsPerMeasure);
    // Find current active beat-position
    let activeBeatPos = -1;
    if (activeIdx >= 0) {
      let acc = 0;
      for (let m = 0; m < activeIdx; m++) acc += phrase[m].b;
      activeBeatPos = acc;
    }
    countLabels = detected.map((d) => ({
      x: contentX + d.at * pxPerBeat + (pxPerBeat * 0.04),
      word: d.word,
      isMain: d.main,
      isActive: activeBeatPos >= 0 && Math.abs(activeBeatPos - d.at) < 0.05,
    }));
  }
  // When tab is hidden, the bottom of the SVG must still extend below the
  // lowest notehead + any pitch label, or low notes (those with frets below
  // the staff) will be clipped out of view.
  const stafBottomY = Math.max(
    lineY(4) + (large ? 28 : 22),
    lowestNoteY + labelSpace + (large ? 14 : 10)
  );
  const bottomY = showTab ? tabY(0) + 22 : stafBottomY;
  const countRowY = bottomY + (large ? 18 : 12);
  const viewBoxH = showCounts ? countRowY + (large ? 12 : 8) : bottomY + 4;
  // When zoomed beyond default, render at natural pixel size so container scrolls.
  const svgWidth = zoom > 1 ? width : "100%";
  const svgHeight = zoom > 1 ? viewBoxH * zoom : "auto";

  return (
    <svg viewBox={`0 0 ${width} ${viewBoxH}`} width={svgWidth} height={svgHeight}
      style={{ display: "block" }} preserveAspectRatio="xMinYMin meet">
      {/* staff lines */}
      {[0,1,2,3,4].map((i) => (
        <line key={`s${i}`} x1="14" y1={lineY(i)} x2={width - 12} y2={lineY(i)} stroke="#b9a888" strokeWidth="1" />
      ))}
      <text x="16" y={lineY(4) + 2} fontSize="50" fill="#7a5b22" fontFamily="serif">&#119070;</text>
      <text x="30" y={lineY(4) + 22} fontSize="11" fill="#7a5b22" fontStyle="italic" fontFamily="serif">8</text>
      {/* Bar number at start of each chunk (multi-line mode) */}
      {isChunk && chunkInfo && chunkInfo.total > 1 && (
        <text x={width - 14} y={lineY(0) - 6} textAnchor="end" fontSize="11"
          fill="#a99878" fontFamily="'Outfit',sans-serif" fontStyle="italic">
          Line {chunkInfo.index + 1} of {chunkInfo.total} · bar {chunkInfo.firstBar}
        </text>
      )}
      {/* TAB label + 6 lines — only if tab is enabled */}
      {showTab && (
        <>
          <text x="14" y={tabTop + 28} fontSize="15" fill="#7a5b22" fontFamily="serif" fontWeight="bold">T
            <tspan x="14" dy="13">A</tspan><tspan x="14" dy="13">B</tspan></text>
          {[0,1,2,3,4,5].map((str) => (
            <line key={`t${str}`} x1="38" y1={tabY(str)} x2={width - 12} y2={tabY(str)} stroke="#c9b896" strokeWidth="1" />
          ))}
        </>
      )}
      {/* time sig */}
      <text x={60} y={lineY(2) + 1} fontSize="18" fill="#241c12" fontFamily="serif" fontWeight="bold">{ts[0]}</text>
      <text x={60} y={lineY(4) + 1} fontSize="18" fill="#241c12" fontFamily="serif" fontWeight="bold">{ts[1]}</text>
      {/* key sig */}
      {keySig.sf.map((pc, i) => {
        const refMidi = sharpKey ? [78,73,80,75,70,77,72][i] : [70,75,68,73,66,71,64][i];
        return <text key={i} x={74 + i*8} y={yFor(refMidi) + 4} fontSize="15" fill="#7a5b22" fontFamily="serif">{sharpKey ? "\u266F" : "\u266D"}</text>;
      })}
      {/* bar lines */}
      {bars.map((bx, i) => (
        <line key={`b${i}`} x1={bx} y1={lineY(0)} x2={bx} y2={showTab ? tabY(0) : lineY(4) + 4} stroke="#d8c9a6" strokeWidth="1" />
      ))}
      {els}
      {/* count row */}
      {countLabels.length > 0 && (
        <g>
          <text x={14} y={countRowY + (large ? 4 : 2)} fontSize={large ? 13 : 10}
            fill="#7a5b22" fontFamily="'Outfit',sans-serif" fontStyle="italic">count</text>
          {countLabels.map((cl, i) => (
            <text key={i} x={cl.x} y={countRowY + (large ? 4 : 2)}
              textAnchor="middle"
              fontSize={cl.isMain ? (large ? 16 : 12) : (large ? 12 : 10)}
              fontWeight={cl.isMain ? 700 : 500}
              fontFamily="'Outfit',sans-serif"
              fill={cl.isActive ? "#d4582b" : (cl.isMain ? "#241c12" : "#7a5b22")}>
              {cl.word}
            </text>
          ))}
        </g>
      )}
      {/* playhead */}
      {activeIdx >= 0 && (
        <line x1={headX} y1={lineY(0) - 6} x2={headX} y2={showTab ? tabY(0) + 6 : lineY(4) + 8} stroke="#d4582b" strokeWidth="2" opacity="0.7" />
      )}
    </svg>
  );
}

// =====================================================================
// EXERCISE GENERATOR — procedurally builds 500–1000 graded exercises
// covering EVERY string and EVERY fret region from 0 to 24.
// Each exercise carries its position window so fingering can be shown.
// =====================================================================

// Deterministic pseudo-random so the same exercise id always regenerates
// identically (stable practice material, no flicker).
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Position windows spanning the whole neck (4-fret hand spans + open).
const GEN_POSITIONS = [
  { lo: 0, hi: 3, name: "Open Position (0–3)" },
  { lo: 2, hi: 5, name: "2nd Position (2–5)" },
  { lo: 4, hi: 7, name: "4th Position (4–7)" },
  { lo: 5, hi: 8, name: "5th Position (5–8)" },
  { lo: 7, hi: 10, name: "7th Position (7–10)" },
  { lo: 9, hi: 12, name: "9th Position (9–12)" },
  { lo: 10, hi: 13, name: "10th Position (10–13)" },
  { lo: 12, hi: 15, name: "12th Position (12–15)" },
  { lo: 14, hi: 17, name: "14th Position (14–17)" },
  { lo: 15, hi: 18, name: "15th Position (15–18)" },
  { lo: 17, hi: 20, name: "17th Position (17–20)" },
  { lo: 19, hi: 22, name: "19th Position (19–22)" },
  { lo: 21, hi: 24, name: "21st Position (21–24)" },
];

// String groupings: single strings (all 6), then pairs, then full.
const STRING_GROUPS = [
  { id: "s5", strings: [5], name: "1st string (high E)" },
  { id: "s4", strings: [4], name: "2nd string (B)" },
  { id: "s3", strings: [3], name: "3rd string (G)" },
  { id: "s2", strings: [2], name: "4th string (D)" },
  { id: "s1", strings: [1], name: "5th string (A)" },
  { id: "s0", strings: [0], name: "6th string (low E)" },
  { id: "hi", strings: [3, 4, 5], name: "Treble strings (G-B-e)" },
  { id: "lo", strings: [0, 1, 2], name: "Bass strings (E-A-D)" },
  { id: "all", strings: [0, 1, 2, 3, 4, 5], name: "All six strings" },
];

// Rhythm palettes by difficulty stage.
const GEN_RHYTHMS = [
  [1, 1, 1, 1],                 // 1: quarters
  [1, 1, 0.5, 0.5, 1],          // 2: + eighths
  [0.5, 0.5, 0.5, 0.5, 1, 1],   // 3: eighth runs
  [1, 0.5, 0.5, 0.25, 0.25, 0.5, 0.5], // 4: sixteenths
  [0.25, 0.25, 0.25, 0.25, 0.5, 0.5, 1], // 5: dense
];

// Patterns shape the contour of the line.
const GEN_PATTERNS = ["ascending", "descending", "zigzag", "skip", "pedal", "random"];

// Build one exercise from (posIdx, groupIdx, patternIdx, stage, variant).
// =====================================================================
// DISCOVERY SEQUENCE — a gradual, curriculum-aware generator that
// introduces notes one at a time. Each "stage" of the sequence unlocks
// a new note and the next exercises mix it with previously-learned notes.
// This produces a SEQUENTIAL learning curve, not a parameter-picker.
// =====================================================================

// Defines the order in which notes are unlocked: open position first,
// string by string, then chromatic notes (#/b) within each string, then
// moving up the neck. Each entry: {s, f, name, gateLow}
// - The exercise unlocking a new note appears at index `gateLow`.
// - For ~4 exercises after a note unlocks, the new note is featured
//   heavily; afterwards it joins the pool naturally.
const DISCOVERY_NOTES = [
  // ---- Open position: 1st string ----
  { s: 5, f: 0, intro: "Open E (1st string)" },
  { s: 5, f: 1, intro: "F (1st string, fret 1)" },
  { s: 5, f: 3, intro: "G (1st string, fret 3)" },
  { s: 5, f: 2, intro: "F# (1st string, fret 2) - first sharp" },
  // ---- 2nd string ----
  { s: 4, f: 0, intro: "Open B (2nd string)" },
  { s: 4, f: 1, intro: "C (2nd string, fret 1)" },
  { s: 4, f: 3, intro: "D (2nd string, fret 3)" },
  { s: 4, f: 2, intro: "C# (2nd string, fret 2)" },
  // ---- 3rd string ----
  { s: 3, f: 0, intro: "Open G (3rd string)" },
  { s: 3, f: 2, intro: "A (3rd string, fret 2)" },
  { s: 3, f: 1, intro: "G# (3rd string, fret 1)" },
  // ---- 4th string ----
  { s: 2, f: 0, intro: "Open D (4th string)" },
  { s: 2, f: 2, intro: "E (4th string, fret 2)" },
  { s: 2, f: 3, intro: "F (4th string, fret 3)" },
  { s: 2, f: 1, intro: "Eb (4th string, fret 1)" },
  { s: 2, f: 4, intro: "F# (4th string, fret 4)" },
  // ---- 5th string ----
  { s: 1, f: 0, intro: "Open A (5th string)" },
  { s: 1, f: 2, intro: "B (5th string, fret 2)" },
  { s: 1, f: 3, intro: "C (5th string, fret 3)" },
  { s: 1, f: 1, intro: "Bb (5th string, fret 1)" },
  { s: 1, f: 5, intro: "D (5th string, fret 5)" },
  // ---- 6th string ----
  { s: 0, f: 0, intro: "Open low E (6th string)" },
  { s: 0, f: 3, intro: "G (6th string, fret 3)" },
  { s: 0, f: 5, intro: "A (6th string, fret 5)" },
  { s: 0, f: 1, intro: "F (6th string, fret 1)" },
  { s: 0, f: 7, intro: "B (6th string, fret 7)" },
  { s: 0, f: 8, intro: "C (6th string, fret 8)" },
  // ---- 5th-position cluster ----
  { s: 5, f: 5, intro: "A (1st string, fret 5)" },
  { s: 5, f: 7, intro: "B (1st string, fret 7)" },
  { s: 5, f: 8, intro: "C (1st string, fret 8)" },
  { s: 4, f: 5, intro: "E (2nd string, fret 5)" },
  { s: 4, f: 6, intro: "F (2nd string, fret 6)" },
  { s: 4, f: 8, intro: "G (2nd string, fret 8)" },
  { s: 3, f: 5, intro: "C (3rd string, fret 5)" },
  { s: 3, f: 7, intro: "D (3rd string, fret 7)" },
  { s: 3, f: 9, intro: "E (3rd string, fret 9)" },
  { s: 2, f: 5, intro: "G (4th string, fret 5)" },
  { s: 2, f: 7, intro: "A (4th string, fret 7)" },
  { s: 1, f: 7, intro: "E (5th string, fret 7)" },
  { s: 1, f: 8, intro: "F (5th string, fret 8)" },
  { s: 1, f: 10, intro: "G (5th string, fret 10)" },
  // ---- 7th-position cluster ----
  { s: 5, f: 10, intro: "D (1st string, fret 10)" },
  { s: 5, f: 12, intro: "E octave (1st string, fret 12)" },
  { s: 4, f: 10, intro: "A (2nd string, fret 10)" },
  { s: 4, f: 12, intro: "B octave (2nd string, fret 12)" },
  { s: 3, f: 10, intro: "F (3rd string, fret 10)" },
  { s: 3, f: 12, intro: "G octave (3rd string, fret 12)" },
  // ---- 10th–12th cluster ----
  { s: 5, f: 13, intro: "F octave (1st string, fret 13)" },
  { s: 5, f: 15, intro: "G octave (1st string, fret 15)" },
  { s: 5, f: 17, intro: "A (1st string, fret 17)" },
  { s: 4, f: 13, intro: "C octave (2nd string, fret 13)" },
  { s: 4, f: 15, intro: "D octave (2nd string, fret 15)" },
  { s: 4, f: 17, intro: "E (2nd string, fret 17)" },
  { s: 3, f: 14, intro: "A (3rd string, fret 14)" },
  { s: 3, f: 17, intro: "C (3rd string, fret 17)" },
  // ---- Upper extreme ----
  { s: 5, f: 19, intro: "B (1st string, fret 19)" },
  { s: 5, f: 20, intro: "C (1st string, fret 20)" },
  { s: 5, f: 22, intro: "D (1st string, fret 22)" },
  { s: 5, f: 24, intro: "E two octaves up (1st string, fret 24)" },
  { s: 4, f: 19, intro: "F# (2nd string, fret 19)" },
  { s: 4, f: 22, intro: "A (2nd string, fret 22)" },
  // ---- Bass cluster (low strings, higher frets) ----
  { s: 0, f: 10, intro: "D (6th string, fret 10)" },
  { s: 0, f: 12, intro: "E octave (6th string, fret 12)" },
  { s: 0, f: 15, intro: "G (6th string, fret 15)" },
  { s: 1, f: 12, intro: "A octave (5th string, fret 12)" },
  { s: 1, f: 14, intro: "B (5th string, fret 14)" },
  { s: 1, f: 15, intro: "C (5th string, fret 15)" },
  { s: 2, f: 10, intro: "C (4th string, fret 10)" },
  { s: 2, f: 12, intro: "D octave (4th string, fret 12)" },
  { s: 2, f: 14, intro: "E (4th string, fret 14)" },
  { s: 2, f: 17, intro: "G (4th string, fret 17)" },
];

// Each new note gets 16 exercises before the next is unlocked.
// Block has 4 rhythmic phases × 4 variants = 16 exercises with rich variety.
const EXERCISES_PER_UNLOCK = 16;
const DISCOVERY_TOTAL = DISCOVERY_NOTES.length * EXERCISES_PER_UNLOCK;

// Rhythmic flavor library — each block cycles through 4 phases so even
// "introductory" exercises get rhythmic variety, not just quarters.
const RHYTHM_PHASES = [
  // Phase 1: introduction — mostly long values to absorb the new note
  [
    [2, 1, 1],
    [1, 1, 2],
    [1, 1, 1, 1],
    [2, 2],
  ],
  // Phase 2: add eighth notes
  [
    [1, 0.5, 0.5, 1, 1],
    [0.5, 0.5, 1, 0.5, 0.5, 1],
    [1, 1, 0.5, 0.5, 1],
    [0.5, 0.5, 0.5, 0.5, 1, 1],
  ],
  // Phase 3: dotted rhythms and syncopation
  [
    [1.5, 0.5, 1, 1],
    [0.75, 0.25, 0.5, 0.5, 1, 1],
    [1, 0.5, 0.5, 1.5, 0.5],
    [0.5, 1, 0.5, 1, 1],
  ],
  // Phase 4: introduce sixteenths
  [
    [0.25, 0.25, 0.5, 1, 1, 1],
    [0.5, 0.25, 0.25, 1, 0.5, 0.5, 1],
    [1, 0.25, 0.25, 0.25, 0.25, 1, 1],
    [0.25, 0.25, 0.25, 0.25, 0.5, 0.5, 1, 1],
  ],
];

function discoveryExerciseAt(index) {
  const unlockIdx = Math.min(DISCOVERY_NOTES.length - 1,
    Math.floor(index / EXERCISES_PER_UNLOCK));
  const positionInBlock = index % EXERCISES_PER_UNLOCK;
  const phaseIdx = Math.floor(positionInBlock / 4); // 0..3
  const variantInPhase = positionInBlock % 4;       // 0..3
  const unlocked = DISCOVERY_NOTES.slice(0, unlockIdx + 1);
  const newest = DISCOVERY_NOTES[unlockIdx];
  const rhythm = RHYTHM_PHASES[phaseIdx][variantInPhase];

  // Position window: covers the newest note plus a comfortable fingering range
  const posLo = Math.max(0, newest.f <= 3 ? 0 : newest.f - 2);
  const posHi = Math.min(24, posLo + 4);

  // Deterministic RNG per exercise so the same exercise always regenerates
  const rng = mulberry32((index * 9973) ^ 524287);

  // Build a note sequence — total beat budget fills a comfortable 8-beat phrase
  const N = rhythm.length * 2; // enough notes for two repeats of the rhythm pattern
  const phrase = [];
  let beatTotal = 0;
  const targetBeats = 16; // four bars of 4/4
  let noteCount = 0;

  while (beatTotal < targetBeats - 0.01 && noteCount < 32) {
    let chosen;
    if (positionInBlock === 0 && noteCount < 4) {
      chosen = newest; // emphasize newest in the block opener
    } else if (positionInBlock <= 1 && noteCount % 2 === 0) {
      chosen = newest;
    } else if (rng() < 0.35) {
      chosen = newest;
    } else {
      chosen = unlocked[Math.floor(rng() * unlocked.length)];
    }
    let b = rhythm[noteCount % rhythm.length];
    // If this beat would overflow the remaining budget, shrink it
    if (beatTotal + b > targetBeats + 0.01) b = targetBeats - beatTotal;
    if (b <= 0) break;
    phrase.push({ s: chosen.s, f: chosen.f, b });
    beatTotal += b;
    noteCount++;
  }

  // Pad to whole bar
  const rem = beatTotal % 4;
  if (rem > 0.01) phrase.push({ rest: true, b: 4 - rem });

  // Stage label reflects rhythmic complexity
  const stage = phaseIdx + 1;

  return {
    phrase,
    pos: { lo: posLo, hi: posHi, name: `Frets ${posLo}–${posHi}` },
    newNote: newest,
    isNewNoteIntro: positionInBlock === 0,
    unlockedCount: unlocked.length,
    totalNotes: DISCOVERY_NOTES.length,
    stage,
  };
}

function genExercise(posIdx, groupIdx, patternIdx, stage, variant) {
  const pos = GEN_POSITIONS[posIdx];
  const group = STRING_GROUPS[groupIdx];
  const pattern = GEN_PATTERNS[patternIdx];
  const rng = mulberry32(
    (posIdx * 9973) ^ (groupIdx * 131) ^ (patternIdx * 31) ^ (stage * 7) ^ (variant * 524287)
  );

  // candidate fret list for this window (include open string if window starts at 0)
  const frets = [];
  for (let f = pos.lo; f <= pos.hi; f++) frets.push(f);
  if (pos.lo <= 1) frets.unshift(0);

  // build a sequence of {s,f} note slots following the pattern
  const slots = [];
  const len = 8 + (stage >= 3 ? 4 : 0);
  let fi = 0, dir = 1;
  for (let i = 0; i < len; i++) {
    const str = group.strings[Math.floor(rng() * group.strings.length)];
    let fret;
    switch (pattern) {
      case "ascending": fret = frets[Math.min(frets.length - 1, fi)]; fi++; break;
      case "descending": fret = frets[Math.max(0, frets.length - 1 - fi)]; fi++; break;
      case "zigzag":
        fret = frets[fi]; fi += dir;
        if (fi >= frets.length - 1 || fi <= 0) dir *= -1;
        break;
      case "skip": fret = frets[(i * 2) % frets.length]; break;
      case "pedal": fret = i % 2 === 0 ? frets[0] : frets[Math.floor(rng() * frets.length)]; break;
      default: fret = frets[Math.floor(rng() * frets.length)];
    }
    if (fret == null) fret = frets[Math.floor(rng() * frets.length)];
    slots.push({ s: str, f: fret });
  }

  // apply rhythm, fitting into whole 4/4 measures
  const rhythm = GEN_RHYTHMS[stage - 1];
  const phrase = [];
  let beatTotal = 0;
  for (let i = 0; i < slots.length; i++) {
    const b = rhythm[i % rhythm.length];
    phrase.push({ s: slots[i].s, f: slots[i].f, b });
    beatTotal += b;
  }
  // pad to a multiple of 4 beats with a rest
  const rem = beatTotal % 4;
  if (rem > 0.01) phrase.push({ rest: true, b: 4 - rem });

  return { phrase, pos, group, pattern, stage };
}

// The full catalog is the cartesian product; we expose a count and an
// addressing scheme rather than materializing all of them at once.
const GEN_VARIANTS = 2; // variants per combo
const GEN_TOTAL =
  GEN_POSITIONS.length * STRING_GROUPS.length * GEN_PATTERNS.length * GEN_VARIANTS;
// = 13 * 9 * 6 * 2 = 1404 unique exercises across the whole neck.

// Map a flat index -> generation coordinates.
function exerciseAt(index, stage) {
  const v = index % GEN_VARIANTS;
  let q = Math.floor(index / GEN_VARIANTS);
  const pat = q % GEN_PATTERNS.length; q = Math.floor(q / GEN_PATTERNS.length);
  const grp = q % STRING_GROUPS.length; q = Math.floor(q / STRING_GROUPS.length);
  const pos = q % GEN_POSITIONS.length;
  return genExercise(pos, grp, pat, stage, v);
}

// =====================================================================
// EXERCISE LAB — browse & practice the generated bank
// =====================================================================
function ExerciseLab({ tone }) {
  const [posIdx, setPosIdx] = React.useState(0);
  const [groupIdx, setGroupIdx] = React.useState(8); // all strings
  const [stage, setStage] = React.useState(2);
  const [patternIdx, setPatternIdx] = React.useState(0);
  const [variant, setVariant] = React.useState(0);
  const [showFingers, setShowFingers] = React.useState(true);

  const ex = React.useMemo(
    () => genExercise(posIdx, groupIdx, patternIdx, stage, variant),
    [posIdx, groupIdx, patternIdx, stage, variant]
  );

  // how many exercises this filter (position × group) yields:
  const perFilter = GEN_PATTERNS.length * GEN_VARIANTS;

  const shuffle = () => {
    setPatternIdx(Math.floor(Math.random() * GEN_PATTERNS.length));
    setVariant(Math.floor(Math.random() * GEN_VARIANTS));
  };

  return (
    <div>
      <h2 style={{ ...S.labH, fontSize: 28, marginBottom: 4 }}>Exercise Lab</h2>
      <p style={{ color: C.dim, lineHeight: 1.6, marginBottom: 18 }}>
        Over <strong>{GEN_TOTAL.toLocaleString()}</strong> graded exercises covering
        every string and every fret from open position to the 24th — generated on the
        fly so the bank never runs dry. Pick a region of the neck and a difficulty, or
        hit shuffle. Fingering and the exact fret position are shown for every note.
      </p>

      <div style={S.controls}>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Neck region</span>
          <select value={posIdx} onChange={(e) => setPosIdx(+e.target.value)} style={S.select}>
            {GEN_POSITIONS.map((p, i) => <option key={i} value={i}>{p.name}</option>)}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Strings</span>
          <select value={groupIdx} onChange={(e) => setGroupIdx(+e.target.value)} style={S.select}>
            {STRING_GROUPS.map((g, i) => <option key={i} value={i}>{g.name}</option>)}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Difficulty</span>
          <select value={stage} onChange={(e) => setStage(+e.target.value)} style={S.select}>
            {[1,2,3,4,5].map((s) => (
              <option key={s} value={s}>Stage {s} · {["Quarters","+ Eighths","Eighth runs","Sixteenths","Dense"][s-1]}</option>
            ))}
          </select>
        </label>
        <label style={S.selWrap}>
          <span style={S.selLabel}>Pattern</span>
          <select value={patternIdx} onChange={(e) => setPatternIdx(+e.target.value)} style={S.select}>
            {GEN_PATTERNS.map((p, i) => <option key={i} value={i}>{p}</option>)}
          </select>
        </label>
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center", margin: "4px 0 16px", flexWrap: "wrap" }}>
        <button className="cta" style={S.cta} onClick={shuffle}>🎲 Shuffle exercise</button>
        <div style={{ display: "flex", gap: 6 }}>
          {Array.from({ length: GEN_VARIANTS }).map((_, v) => (
            <button key={v} onClick={() => setVariant(v)}
              style={{ ...S.chip, background: variant === v ? C.brass : C.panel2, color: variant === v ? C.bg : C.ink }}>
              Variant {v + 1}
            </button>
          ))}
        </div>
        <label style={{ ...S.toggle, marginLeft: "auto" }}>
          <input type="checkbox" checked={showFingers} onChange={(e) => setShowFingers(e.target.checked)} />
          <span>Show fingering</span>
        </label>
      </div>

      <div style={{ color: C.dim, fontSize: 13, marginBottom: 10 }}>
        {ex.pos.name} · {ex.group.name} · {ex.pattern} · {perFilter} exercises in this region/string combo
      </div>

      <TransportPlayer phrase={ex.phrase} ts={[4, 4]} keyIdx={0}
        bpm={[70,80,90,80,76][stage-1]} tone={tone}
        fingerPos={ex.pos.lo} showFingers={showFingers} />

      <div style={S.tutCallout}>
        <b>Fingering rule (position playing):</b> in this region your index finger
        covers fret {ex.pos.lo === 0 ? 1 : ex.pos.lo}, and each higher finger takes the
        next fret — middle, ring, then pinky. <b>0</b> means an open string (no finger).
        Loop it slowly until the shape is automatic.
      </div>
    </div>
  );
}


// =====================================================================
// JOURNEY — a guided, story-like path. Each step introduces 1–3 new
// notes, drills them, then applies them in a FRESH rhyme/song that uses
// ONLY notes learned so far. The learner discovers the fretboard
// naturally, never hand-picking frets — the path leads.
// String idx: 0=low E(6) 1=A(5) 2=D(4) 3=G(3) 4=B(2) 5=high e(1)
// Note tokens: n(string, fret, beats), r(beats) for a rest
// =====================================================================
const JOURNEY = [
  // ===== OPEN POSITION — 1st STRING =====
  {
    id: "j01", title: "Step 1 — Meet open E", tier: "Open Position", color: C.green,
    story: "Your very first note. Pluck the thinnest string with nothing pressed. That sound is E — your home base.",
    newNotes: [{ s: 5, f: 0, name: "E", label: "open 1st string", finger: "0 (no finger)" }],
    drills: [
      { t: "Steady pulse", goal: "Four even quarter notes — count 1-2-3-4.",
        phrase: [n(5,0,1),n(5,0,1),n(5,0,1),n(5,0,1)] },
      { t: "Eighth strums", goal: "Twice as fast — say '1-and-2-and'.",
        phrase: [n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,0,1),n(5,0,1)] },
    ],
    song: { title: "Pulse Chant", origin: "Original warmup", bpm: 80,
      note: "Just one note — but it's music. Feel the beat.",
      phrase: [n(5,0,1),n(5,0,1),n(5,0,2), n(5,0,1),n(5,0,1),n(5,0,2),
               n(5,0,0.5),n(5,0,0.5),n(5,0,1),n(5,0,0.5),n(5,0,0.5),n(5,0,1),
               n(5,0,4)] }
  },
  {
    id: "j02", title: "Step 2 — F joins E", tier: "Open Position", color: C.green,
    story: "Press the 1st fret of the thin E string with your index finger. That's F — a half step above E. Small move, huge difference.",
    newNotes: [{ s: 5, f: 1, name: "F", label: "1st string, fret 1", finger: "1 (index)" }],
    drills: [
      { t: "E to F and back", goal: "Lift cleanly between them.",
        phrase: [n(5,0,1),n(5,1,1),n(5,0,1),n(5,1,1)] },
      { t: "F held", goal: "Hold F for a full bar.",
        phrase: [n(5,0,1),n(5,1,1),n(5,1,2)] },
      { t: "Quick alternation", goal: "Eighth notes — keep the index hovering.",
        phrase: [n(5,0,0.5),n(5,1,0.5),n(5,0,0.5),n(5,1,0.5),n(5,0,1),n(5,1,1)] },
    ],
    song: { title: "Half-step Lullaby", origin: "Original rhyme", bpm: 76,
      note: "A two-note melody that already sounds wistful.",
      phrase: [n(5,0,1),n(5,1,1),n(5,0,2), n(5,1,1),n(5,0,1),n(5,1,2),
               n(5,0,0.5),n(5,1,0.5),n(5,0,0.5),n(5,1,0.5),n(5,0,2), n(5,1,4)] }
  },
  {
    id: "j03", title: "Step 3 — G arrives", tier: "Open Position", color: C.green,
    story: "Now press fret 3 with your ring finger. That's G. You now have three notes on one string — enough for real tunes.",
    newNotes: [{ s: 5, f: 3, name: "G", label: "1st string, fret 3", finger: "3 (ring)" }],
    drills: [
      { t: "E-F-G climb", goal: "Walk up the string with index then ring.",
        phrase: [n(5,0,1),n(5,1,1),n(5,3,1),r(1)] },
      { t: "G-F-E descend", goal: "Come back down.",
        phrase: [n(5,3,1),n(5,1,1),n(5,0,1),r(1)] },
      { t: "Skip jumps", goal: "Skip the middle note — E to G and back.",
        phrase: [n(5,0,1),n(5,3,1),n(5,1,1),n(5,0,1)] },
    ],
    song: { title: "Hot Cross Buns", origin: "Traditional (public domain)", bpm: 90,
      note: "Your first real song — kids have learned music with this for centuries.",
      phrase: [n(5,3,1),n(5,1,1),n(5,0,2), n(5,3,1),n(5,1,1),n(5,0,2),
               n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,0,0.5),n(5,1,0.5),n(5,1,0.5),n(5,1,0.5),n(5,1,0.5),
               n(5,3,1),n(5,1,1),n(5,0,2)] }
  },
  // ===== OPEN POSITION — 2nd STRING =====
  {
    id: "j04", title: "Step 4 — Drop to open B", tier: "Open Position", color: C.green,
    story: "Move to the second-thinnest string and pluck it open. That's B — a half step below middle C. You've now crossed strings.",
    newNotes: [{ s: 4, f: 0, name: "B", label: "open 2nd string", finger: "0 (no finger)" }],
    drills: [
      { t: "Cross-string", goal: "Jump cleanly between E and B.",
        phrase: [n(5,0,1),n(4,0,1),n(5,0,1),n(4,0,1)] },
      { t: "B-E-G arpeggio", goal: "Three notes outlining a chord.",
        phrase: [n(4,0,1),n(5,0,1),n(5,3,1),r(1)] },
    ],
    song: { title: "Cradle Song", origin: "Original lullaby", bpm: 80,
      note: "A gentle melody that uses your new low note as a resting place.",
      phrase: [n(5,0,1),n(5,1,1),n(5,3,2), n(5,3,1),n(5,1,1),n(4,0,2),
               n(4,0,1),n(5,0,1),n(5,1,1),n(5,3,1), n(4,0,4)] }
  },
  {
    id: "j05", title: "Step 5 — C, the famous note", tier: "Open Position", color: C.green,
    story: "Press fret 1 of the B string with your index. That's C — the home note of music theory. Western melody revolves around it.",
    newNotes: [{ s: 4, f: 1, name: "C", label: "2nd string, fret 1", finger: "1 (index)" }],
    drills: [
      { t: "B to C", goal: "Half-step on a new string.",
        phrase: [n(4,0,1),n(4,1,1),n(4,0,1),n(4,1,1)] },
      { t: "C in context", goal: "Mix C with notes you know.",
        phrase: [n(5,0,1),n(4,1,1),n(5,0,1),n(4,0,1)] },
      { t: "Ascending pentatonic-ish", goal: "C-E-G upward sweep.",
        phrase: [n(4,1,1),n(5,0,1),n(5,3,1),r(1)] },
    ],
    song: { title: "Ode to Joy (opening)", origin: "Beethoven, 1824 (public domain)", bpm: 95,
      note: "Beethoven's most famous melody — and you can play its first phrase now.",
      phrase: [n(4,1,1),n(4,1,1),n(5,0,1),n(5,1,1),
               n(5,1,1),n(5,0,1),n(4,1,1),n(4,0,1),
               n(4,0,1),n(4,0,1),n(4,1,1),n(4,1,1),
               n(4,1,2),r(2)] }
  },
  {
    id: "j06", title: "Step 6 — D rounds out the 2nd string", tier: "Open Position", color: C.green,
    story: "Ring finger at fret 3 of the B string. That's D. The 2nd string now has B-C-D — and combined with E-F-G above, you have a full diatonic scale fragment.",
    newNotes: [{ s: 4, f: 3, name: "D", label: "2nd string, fret 3", finger: "3 (ring)" }],
    drills: [
      { t: "B-C-D climb", goal: "Walk up the second string.",
        phrase: [n(4,0,1),n(4,1,1),n(4,3,1),r(1)] },
      { t: "Full scale fragment", goal: "B-C-D-E-F-G — six notes in a row.",
        phrase: [n(4,0,0.5),n(4,1,0.5),n(4,3,0.5),n(5,0,0.5),n(5,1,0.5),n(5,3,0.5),r(1)] },
    ],
    song: { title: "Mary Had a Little Lamb", origin: "Traditional (public domain)", bpm: 95,
      note: "Every child's first melody. Notice the natural rise and fall.",
      phrase: [n(5,1,1),n(4,3,1),n(4,1,1),n(4,3,1),
               n(5,1,1),n(5,1,1),n(5,1,2),
               n(4,3,1),n(4,3,1),n(4,3,2),
               n(5,1,1),n(5,3,1),n(5,3,2),
               n(5,1,1),n(4,3,1),n(4,1,1),n(4,3,1),
               n(5,1,1),n(5,1,1),n(5,1,1),n(5,1,1),
               n(5,1,1),n(4,3,1),n(4,3,1),n(5,1,1),
               n(4,3,4)] }
  },
  {
    id: "j07", title: "Step 7 — A carol from familiar ground", tier: "Open Position", color: C.brass,
    story: "You haven't learned a new note this step — instead, you'll use everything so far to play a Christmas classic. Master songs before piling on more notes.",
    newNotes: [],
    drills: [
      { t: "Repeated E", goal: "The 'jingle' pulse — keep it steady.",
        phrase: [n(5,0,1),n(5,0,1),n(5,0,2)] },
      { t: "Descending answer", goal: "D-C-B walking down.",
        phrase: [n(4,3,1),n(4,1,1),n(4,0,1),r(1)] },
    ],
    song: { title: "Jingle Bells", origin: "J.L. Pierpont, 1857 (public domain)", bpm: 105,
      note: "The most-played carol in history. You can play it.",
      phrase: [n(5,0,1),n(5,0,1),n(5,0,2),  n(5,0,1),n(5,0,1),n(5,0,2),
               n(5,0,1),n(5,3,1),n(4,1,1.5),n(4,3,0.5),  n(5,0,4),
               n(5,1,1),n(5,1,1),n(5,1,1.5),n(5,1,0.5),
               n(5,1,1),n(5,0,1),n(5,0,1),n(5,0,0.5),n(5,0,0.5),
               n(5,0,1),n(5,3,1),n(4,3,1),n(4,1,1),  n(4,0,4)] }
  },
  // ===== 3rd STRING =====
  {
    id: "j08", title: "Step 8 — open G on the 3rd string", tier: "Open Position", color: C.brass,
    story: "Onto the third string. Played open, it's also a G — same letter as fret 3 of the high E, but an octave lower. You'll start to feel the neck's symmetry.",
    newNotes: [{ s: 3, f: 0, name: "G (low)", label: "open 3rd string", finger: "0" }],
    drills: [
      { t: "Octave G", goal: "Hear the same letter, one octave apart.",
        phrase: [n(3,0,1),n(5,3,1),n(3,0,1),n(5,3,1)] },
      { t: "Lower the melody", goal: "Use the new bass G as a pedal.",
        phrase: [n(3,0,1),n(4,0,1),n(3,0,1),n(4,1,1)] },
    ],
    song: { title: "Drone Folk", origin: "Original folk-style piece", bpm: 90,
      note: "Open G becomes a drone under a simple top-string tune.",
      phrase: [n(3,0,2),n(5,0,1),n(5,1,1), n(3,0,2),n(5,3,1),n(5,1,1),
               n(3,0,1),n(4,3,1),n(4,1,1),n(4,0,1), n(3,0,4)] }
  },
  {
    id: "j09", title: "Step 9 — A on the 3rd string", tier: "Open Position", color: C.brass,
    story: "Middle finger, fret 2 of the G string. That's A. With G and A on this string, you've now stepped into the heart of the neck.",
    newNotes: [{ s: 3, f: 2, name: "A", label: "3rd string, fret 2", finger: "2 (middle)" }],
    drills: [
      { t: "G-A pair", goal: "Whole step on the 3rd string.",
        phrase: [n(3,0,1),n(3,2,1),n(3,0,1),n(3,2,1)] },
      { t: "Three-string climb", goal: "Connect strings 3-2-1.",
        phrase: [n(3,0,0.5),n(3,2,0.5),n(4,0,0.5),n(4,1,0.5),n(4,3,0.5),n(5,0,0.5),r(1)] },
    ],
    song: { title: "Au Clair de la Lune", origin: "Traditional French (public domain)", bpm: 100,
      note: "A nursery tune from 1700s France — light and singable.",
      phrase: [n(3,2,1),n(3,2,1),n(3,2,1),n(4,0,1),
               n(4,1,2),r(0.5),n(4,1,0.5),
               n(3,2,1),n(4,1,1),n(3,2,1),n(4,0,1),
               n(3,2,4),r(1)] }
  },
  // ===== 4th STRING =====
  {
    id: "j10", title: "Step 10 — into the bass: open D", tier: "Open Position", color: C.brass,
    story: "Down to the 4th string. Open D is rich and deep — the foundation for countless songs.",
    newNotes: [{ s: 2, f: 0, name: "D (low)", label: "open 4th string", finger: "0" }],
    drills: [
      { t: "D drone", goal: "Steady D underneath.",
        phrase: [n(2,0,1),n(2,0,1),n(2,0,1),n(2,0,1)] },
      { t: "Octave D", goal: "Same letter, different register.",
        phrase: [n(2,0,1),n(4,3,1),n(2,0,1),n(4,3,1)] },
    ],
    song: { title: "When the Saints", origin: "Traditional spiritual (public domain)", bpm: 110,
      note: "A New Orleans staple — bright, hopeful, marchable.",
      phrase: [n(2,0,1),n(3,2,1),n(4,1,1),n(4,3,2),
               n(2,0,1),n(3,2,1),n(4,1,1),n(4,3,2),
               n(2,0,1),n(3,2,1),n(4,1,1),n(4,3,1),
               n(4,1,1),n(3,2,1),n(4,1,2),
               n(3,2,1),n(3,2,1),n(4,1,2),r(2)] }
  },
  {
    id: "j11", title: "Step 11 — E and F on the 4th string", tier: "Open Position", color: C.brass,
    story: "Fret 2 of the D string is E (your low one); fret 3 is F. The lower register fills in. Notice how many places each letter lives on the neck now.",
    newNotes: [
      { s: 2, f: 2, name: "E (low)", label: "4th string, fret 2", finger: "2 (middle)" },
      { s: 2, f: 3, name: "F (low)", label: "4th string, fret 3", finger: "3 (ring)" },
    ],
    drills: [
      { t: "D-E-F walk", goal: "Three-note lower-register climb.",
        phrase: [n(2,0,1),n(2,2,1),n(2,3,1),r(1)] },
      { t: "Octave hop", goal: "Bass E to treble E.",
        phrase: [n(2,2,1),n(5,0,1),n(2,2,1),n(5,0,1)] },
    ],
    song: { title: "Scarborough Fair", origin: "Traditional English (public domain)", bpm: 96,
      note: "A haunting modal folk song in 3/4. Count 1-2-3.",
      phrase: [n(2,0,1),n(2,0,1),n(3,2,1), n(4,0,1.5),n(3,2,0.5),n(3,0,1),
               n(3,2,1),n(2,2,1),n(2,0,1), n(2,0,3),
               n(4,0,1),n(4,3,1),n(5,1,1), n(5,0,1.5),n(4,3,0.5),n(4,1,1),
               n(4,0,1),n(3,2,1),n(4,1,1), n(4,0,3)] }
  },
  // ===== 5th & 6th STRINGS =====
  {
    id: "j12", title: "Step 12 — open A and low E", tier: "Open Position", color: C.ember,
    story: "The two lowest strings, played open. The thickest string is your low E — the root of countless rock songs.",
    newNotes: [
      { s: 1, f: 0, name: "A (low)", label: "open 5th string", finger: "0" },
      { s: 0, f: 0, name: "E (lowest)", label: "open 6th string", finger: "0" },
    ],
    drills: [
      { t: "Six-string sweep", goal: "Pluck every open string in turn.",
        phrase: [n(0,0,0.5),n(1,0,0.5),n(2,0,0.5),n(3,0,0.5),n(4,0,0.5),n(5,0,0.5),r(1)] },
      { t: "Low-E pulse", goal: "The rock foundation — eight steady eighths.",
        phrase: [n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5)] },
    ],
    song: { title: "Bass Drone Étude", origin: "Original", bpm: 100,
      note: "Use your new low notes as a pedal under the top-string melody.",
      phrase: [n(0,0,1),n(1,0,1),n(0,0,1),n(1,0,1),
               n(0,0,0.5),n(1,0,0.5),n(2,0,0.5),n(3,0,0.5),n(4,0,1),n(5,0,1),
               n(0,0,2),n(1,0,2)] }
  },
  // ===== ROCK RIFFS — moving the hand =====
  {
    id: "j13", title: "Step 13 — power-chord roots on the 6th string", tier: "Rock Foundations", color: C.ember,
    story: "Time for riff territory. The 6th string at frets 3 and 5 gives you G and A — the lowest power-chord roots of every rock anthem.",
    newNotes: [
      { s: 0, f: 3, name: "G (lowest)", label: "6th string, fret 3", finger: "3 (ring)" },
      { s: 0, f: 5, name: "A (lowest)", label: "6th string, fret 5", finger: "—" },
    ],
    drills: [
      { t: "E-G-A riff", goal: "Three roots that built rock.",
        phrase: [n(0,0,1),n(0,3,1),n(0,5,1),n(0,3,1)] },
      { t: "Driving eighths", goal: "Palm-mute feel — punchy and tight.",
        phrase: [n(0,0,0.5),n(0,0,0.5),n(0,3,0.5),n(0,0,0.5),n(0,0,0.5),n(0,0,0.5),n(0,5,1)] },
    ],
    song: { title: "Smoke-Style Riff", origin: "Original — in the style of classic rock", bpm: 110,
      note: "An original riff in the spirit of the most famous rock guitar lick ever written.",
      phrase: [n(0,0,0.5),n(0,3,0.5),n(0,5,1), n(0,0,0.5),n(0,3,0.5),n(0,6,0.5),n(0,5,0.5),
               n(0,0,0.5),n(0,3,0.5),n(0,5,1), n(0,3,0.5),n(0,0,1.5),
               n(0,0,0.5),n(0,3,0.5),n(0,5,1), n(0,0,0.5),n(0,3,0.5),n(0,6,0.5),n(0,5,0.5),
               n(0,5,0.5),n(0,3,0.5),n(0,0,3)] }
  },
  {
    id: "j14", title: "Step 14 — the seven-note riff", tier: "Rock Foundations", color: C.ember,
    story: "A 7th-fret root on the 5th string brings E (an octave up from open low E). With it you can play arena-anthem bass lines.",
    newNotes: [
      { s: 1, f: 2, name: "B (low)", label: "5th string, fret 2", finger: "2 (middle)" },
      { s: 1, f: 5, name: "D (low)", label: "5th string, fret 5", finger: "—" },
      { s: 1, f: 7, name: "E (low)", label: "5th string, fret 7", finger: "—" },
    ],
    drills: [
      { t: "Anthem shape", goal: "E-G-E-D-A — the universal riff shape.",
        phrase: [n(1,7,1),n(0,3,1),n(1,7,0.5),n(1,5,1.5)] },
      { t: "Shift practice", goal: "Slide your index between 2 and 5.",
        phrase: [n(1,2,1),n(1,5,1),n(1,2,1),n(1,5,1)] },
    ],
    song: { title: "Stomp-Style Riff", origin: "Original — in the style of stadium rock", bpm: 100,
      note: "A four-note bass riff with the same primal pull as the song everyone knows.",
      phrase: [n(1,7,1),r(0.5),n(1,7,0.5),n(1,10,0.5),n(1,7,0.5),n(1,5,1),
               n(1,3,0.5),n(1,2,0.5),n(1,7,2),
               n(1,7,1),r(0.5),n(1,7,0.5),n(1,10,0.5),n(1,7,0.5),n(1,5,1),
               n(1,3,0.5),n(1,2,0.5),n(0,0,2),r(2)] }
  },
  // ===== 5th POSITION =====
  {
    id: "j15", title: "Step 15 — shifting up: 5th-position roots", tier: "5th Position", color: C.ember,
    story: "Move your whole hand up so the index covers fret 5. New scenery — same letters, new locations. The 5th-fret region is the home of countless solos.",
    newNotes: [
      { s: 5, f: 5, name: "A", label: "1st string, fret 5", finger: "1 (index)" },
      { s: 5, f: 7, name: "B", label: "1st string, fret 7", finger: "3 (ring)" },
      { s: 5, f: 8, name: "C", label: "1st string, fret 8", finger: "4 (pinky)" },
    ],
    drills: [
      { t: "5th-position warmup", goal: "Hand stays planted — only fingers move.",
        phrase: [n(5,5,1),n(5,7,1),n(5,8,1),r(1)] },
      { t: "Hammer-ready", goal: "Quick alternation between index and pinky.",
        phrase: [n(5,5,0.5),n(5,8,0.5),n(5,5,0.5),n(5,8,0.5),n(5,5,1),r(1)] },
    ],
    song: { title: "5th-Fret Folk", origin: "Original étude", bpm: 96,
      note: "A melodic line that lives entirely in the new 5th-position.",
      phrase: [n(5,5,1),n(5,7,1),n(5,8,2),
               n(5,8,0.5),n(5,7,0.5),n(5,5,1),n(5,7,2),
               n(5,5,0.5),n(5,7,0.5),n(5,8,0.5),n(5,7,0.5),n(5,5,2),
               n(5,5,4)] }
  },
  {
    id: "j16", title: "Step 16 — pentatonic blues box", tier: "5th Position", color: C.ember,
    story: "Expand to the 2nd and 3rd strings around fret 5. You're now inside the most famous shape in rock and blues: the A minor pentatonic box.",
    newNotes: [
      { s: 4, f: 5, name: "E", label: "2nd string, fret 5", finger: "1" },
      { s: 4, f: 8, name: "G", label: "2nd string, fret 8", finger: "4" },
      { s: 3, f: 5, name: "C", label: "3rd string, fret 5", finger: "1" },
      { s: 3, f: 7, name: "D", label: "3rd string, fret 7", finger: "3" },
    ],
    drills: [
      { t: "Box ascending", goal: "Up the box one note at a time.",
        phrase: [n(3,5,0.5),n(3,7,0.5),n(4,5,0.5),n(4,8,0.5),n(5,5,0.5),n(5,8,0.5),r(1)] },
      { t: "Box descending", goal: "Reverse it — same notes coming down.",
        phrase: [n(5,8,0.5),n(5,5,0.5),n(4,8,0.5),n(4,5,0.5),n(3,7,0.5),n(3,5,0.5),r(1)] },
      { t: "Blues lick", goal: "A classic phrase from the box.",
        phrase: [n(3,7,0.5),n(4,5,0.5),n(4,8,0.5),n(5,5,1),n(4,8,1)] },
    ],
    song: { title: "Blues Box Solo", origin: "Original — 12-bar feel", bpm: 90,
      note: "A solo that any guitarist would recognize as the language of the blues.",
      phrase: [n(5,5,0.5),n(5,8,0.5),n(4,5,1),n(4,8,0.5),n(5,5,0.5),n(5,8,1),
               n(5,8,0.5),n(4,8,0.5),n(4,5,1),n(5,5,0.5),n(4,8,0.5),n(5,8,1),
               n(3,5,1),n(3,7,0.5),n(4,5,0.5),n(4,8,1),n(5,5,1),
               n(5,5,2),r(2)] }
  },
  // ===== 7th POSITION =====
  {
    id: "j17", title: "Step 17 — climbing to the 7th fret", tier: "7th Position", color: C.brassHi,
    story: "Hand slides up two more frets. The neck is opening up. Here you'll find the 'B at fret 7' that anchors a different shape of the same pentatonic.",
    newNotes: [
      { s: 5, f: 7, name: "B (mid)", label: "1st string, fret 7", finger: "1" },
      { s: 5, f: 10, name: "D", label: "1st string, fret 10", finger: "4" },
      { s: 4, f: 8, name: "G (mid)", label: "2nd string, fret 8", finger: "1" },
      { s: 4, f: 10, name: "A", label: "2nd string, fret 10", finger: "3" },
    ],
    drills: [
      { t: "Position 7 box", goal: "Three-note groups across strings.",
        phrase: [n(5,7,0.5),n(5,10,0.5),n(4,8,0.5),n(4,10,0.5),r(2)] },
      { t: "String-skip", goal: "Leap to the 3rd string and back.",
        phrase: [n(5,7,0.5),n(3,7,0.5),n(5,10,0.5),n(3,9,0.5),r(2)] },
    ],
    song: { title: "House of the Rising Sun-Style", origin: "Original — based on traditional folk feel", bpm: 85,
      note: "An arpeggiated 6/8 ballad reminiscent of the New Orleans classic.",
      phrase: [n(5,7,1),n(5,10,1),n(4,10,1),n(4,8,1),
               n(5,7,2),n(5,10,2),
               n(4,10,1),n(4,8,1),n(5,7,1),n(5,5,1),
               n(5,7,4)] }
  },
  // ===== 9th POSITION =====
  {
    id: "j18", title: "Step 18 — past halfway: 9th position", tier: "9th Position", color: C.brassHi,
    story: "Up at the 9th fret, the strings feel thinner, the notes brighter. Time to learn that the same scale lives in many places.",
    newNotes: [
      { s: 5, f: 9, name: "C#", label: "1st string, fret 9", finger: "1" },
      { s: 5, f: 12, name: "E (high)", label: "1st string, fret 12", finger: "4" },
      { s: 4, f: 10, name: "A", label: "2nd string, fret 10", finger: "2" },
      { s: 4, f: 12, name: "B (high)", label: "2nd string, fret 12", finger: "4" },
    ],
    drills: [
      { t: "Octave marker", goal: "Fret 12 is the octave dot — your roadmap.",
        phrase: [n(5,12,1),n(4,12,1),n(5,12,1),n(4,12,1)] },
      { t: "Wide stretch", goal: "Reach from fret 9 to fret 12 cleanly.",
        phrase: [n(5,9,0.5),n(5,12,0.5),n(5,9,0.5),n(5,12,0.5),r(2)] },
    ],
    song: { title: "Twinkle Up High", origin: "Mozart variation theme (public domain)", bpm: 96,
      note: "The same nursery tune you know — but transposed and high up the neck.",
      phrase: [n(5,12,1),n(5,12,1),n(4,12,1),n(4,12,1),
               n(5,9,1),n(5,9,1),n(4,12,2),
               n(4,12,0.5),n(4,10,0.5),n(5,12,0.5),n(5,9,0.5),n(4,12,2),
               n(5,12,4)] }
  },
  // ===== 12th POSITION =====
  {
    id: "j19", title: "Step 19 — the octave fret", tier: "12th Position", color: "#b06fd6",
    story: "Fret 12 mirrors the open strings — every note here is exactly one octave higher than its open-string counterpart. The neck repeats from here.",
    newNotes: [
      { s: 5, f: 12, name: "E (octave)", label: "1st string, fret 12", finger: "1" },
      { s: 5, f: 13, name: "F (octave)", label: "1st string, fret 13", finger: "2" },
      { s: 5, f: 15, name: "G (octave)", label: "1st string, fret 15", finger: "4" },
    ],
    drills: [
      { t: "Mirror open-position", goal: "Play 'Hot Cross Buns' up here — same shape!",
        phrase: [n(5,15,1),n(5,13,1),n(5,12,2)] },
      { t: "Chromatic climb", goal: "Every fret 12-13-14-15.",
        phrase: [n(5,12,0.5),n(5,13,0.5),n(5,14,0.5),n(5,15,0.5),r(2)] },
    ],
    song: { title: "Hot Cross Buns — Octave Up", origin: "Traditional, transposed", bpm: 100,
      note: "The same notes as Step 3 — but an octave higher. Feel the symmetry of the neck.",
      phrase: [n(5,15,1),n(5,13,1),n(5,12,2), n(5,15,1),n(5,13,1),n(5,12,2),
               n(5,12,0.5),n(5,12,0.5),n(5,12,0.5),n(5,12,0.5),n(5,13,0.5),n(5,13,0.5),n(5,13,0.5),n(5,13,0.5),
               n(5,15,1),n(5,13,1),n(5,12,2)] }
  },
  // ===== 15th POSITION =====
  {
    id: "j20", title: "Step 20 — high-register lead", tier: "15th Position", color: "#b06fd6",
    story: "Sliding up past 15. Fast melodic lines live here — the territory of guitar solos that 'sing'.",
    newNotes: [
      { s: 5, f: 15, name: "G", label: "1st string, fret 15", finger: "1" },
      { s: 5, f: 17, name: "A", label: "1st string, fret 17", finger: "3" },
      { s: 4, f: 17, name: "E", label: "2nd string, fret 17", finger: "3" },
    ],
    drills: [
      { t: "Three-note groups", goal: "Building shred patterns.",
        phrase: [n(5,15,0.5),n(5,17,0.5),n(4,17,0.5),r(2.5)] },
      { t: "Bend-ready", goal: "Land on the bend target — fret 17.",
        phrase: [n(5,15,0.5),n(5,17,1.5),n(5,15,0.5),n(5,17,1.5)] },
    ],
    song: { title: "Sky Solo", origin: "Original — in the style of melodic hard rock", bpm: 100,
      note: "A soaring lead line in the spirit of the biggest melodic-rock solos.",
      phrase: [n(5,15,0.5),n(5,17,0.5),n(4,17,1),n(5,15,0.5),n(5,17,0.5),n(4,17,1),
               n(5,17,1),n(4,17,0.5),n(5,15,0.5),n(5,17,2),
               n(5,15,0.5),n(5,17,0.5),n(5,15,0.5),n(5,17,0.5),n(5,15,2)] }
  },
  // ===== 17th POSITION & SHRED =====
  {
    id: "j21", title: "Step 21 — sweep across strings", tier: "17th Position", color: "#b06fd6",
    story: "Above fret 17, you'll learn to move FAST. Three-notes-per-string shapes let you fly across the neck.",
    newNotes: [
      { s: 4, f: 17, name: "E", label: "2nd string, fret 17", finger: "1" },
      { s: 3, f: 17, name: "C#", label: "3rd string, fret 17", finger: "1" },
      { s: 5, f: 19, name: "B", label: "1st string, fret 19", finger: "3" },
    ],
    drills: [
      { t: "Three per string", goal: "Even sixteenths — keep wrist relaxed.",
        phrase: [n(3,17,0.25),n(3,19,0.25),n(3,21,0.25),n(4,17,0.25),n(4,19,0.25),n(4,21,0.25),n(5,17,0.25),n(5,19,0.25),n(5,21,0.5)] },
    ],
    song: { title: "Cascade", origin: "Original shred étude", bpm: 105,
      note: "A descending-line study. Use the speed slider — start at 50%.",
      phrase: [n(5,17,0.25),n(5,19,0.25),n(5,21,0.25),n(4,17,0.25),n(4,19,0.25),n(4,21,0.25),n(3,17,0.25),n(3,19,0.25),
               n(3,21,0.25),n(3,19,0.25),n(3,17,0.25),n(4,21,0.25),n(4,19,0.25),n(4,17,0.25),n(5,21,0.25),n(5,19,0.25),
               n(5,17,2),r(2)] }
  },
  // ===== EXTREME NECK =====
  {
    id: "j22", title: "Step 22 — frets 19–22: heavy register", tier: "19th Position", color: "#b06fd6",
    story: "We're approaching the edge of the fingerboard. The notes here are bright and biting — the territory of metal soloists.",
    newNotes: [
      { s: 5, f: 19, name: "B", label: "1st string, fret 19", finger: "1" },
      { s: 5, f: 22, name: "D", label: "1st string, fret 22", finger: "4" },
      { s: 4, f: 20, name: "G", label: "2nd string, fret 20", finger: "2" },
    ],
    drills: [
      { t: "Wide grip", goal: "Index at 19, pinky at 22.",
        phrase: [n(5,19,0.5),n(5,22,0.5),n(5,19,0.5),n(5,22,0.5),r(2)] },
      { t: "Box up high", goal: "A pentatonic shape near the body.",
        phrase: [n(5,19,0.5),n(5,22,0.5),n(4,20,0.5),n(4,22,0.5),r(2)] },
    ],
    song: { title: "Phrygian Fury", origin: "Original — in the style of metal solos", bpm: 110,
      note: "An aggressive melodic-minor flavored line up high.",
      phrase: [n(5,19,0.5),n(5,20,0.5),n(5,22,0.5),n(4,20,0.5),n(4,22,1),
               n(5,22,0.5),n(5,20,0.5),n(5,19,0.5),n(4,22,0.5),n(4,20,2),
               n(5,19,0.25),n(5,19,0.25),n(5,19,0.25),n(5,19,0.25),n(5,22,2),r(2)] }
  },
  {
    id: "j23", title: "Step 23 — the 24th fret", tier: "Extreme Neck", color: "#b06fd6",
    story: "The very last fret. Two octaves above the open string. Most guitars top out here — and the notes are pinging, ethereal.",
    newNotes: [
      { s: 5, f: 24, name: "E (two octaves up)", label: "1st string, fret 24", finger: "4" },
      { s: 4, f: 24, name: "B (high)", label: "2nd string, fret 24", finger: "4" },
    ],
    drills: [
      { t: "Two-octave E", goal: "Open E to fret 24 — same note, two octaves apart.",
        phrase: [n(5,0,1),n(5,12,1),n(5,24,2)] },
      { t: "Top-fret tap", goal: "Stretch and accuracy at the limit.",
        phrase: [n(5,22,0.5),n(5,24,0.5),n(5,22,0.5),n(5,24,0.5),r(2)] },
    ],
    song: { title: "Topmost", origin: "Original cadenza", bpm: 90,
      note: "A short cadenza that ends on the very top of the neck.",
      phrase: [n(5,17,0.5),n(5,19,0.5),n(5,20,0.5),n(5,22,0.5),n(5,24,2),
               n(5,22,0.5),n(5,20,0.5),n(5,19,0.5),n(5,17,0.5),n(5,15,2),
               n(5,12,1),n(5,17,1),n(5,24,2)] }
  },
  {
    id: "j24", title: "Step 24 — Mastery: the whole neck in one piece", tier: "Mastery", color: "#e8b85a",
    story: "Your final piece uses every region you've traveled. From open low E to the 24th fret of the high E — the whole guitar in one melody.",
    newNotes: [],
    drills: [
      { t: "Full-neck E", goal: "The same letter, played in every octave.",
        phrase: [n(0,0,1),n(1,7,1),n(2,2,1),n(5,0,1),n(5,12,1),n(5,24,1),r(2)] },
    ],
    song: { title: "Journey's End", origin: "Original capstone", bpm: 90,
      note: "Every position you've learned, woven together. You have arrived.",
      phrase: [n(0,0,0.5),n(1,0,0.5),n(2,0,0.5),n(3,0,0.5),n(4,0,0.5),n(5,0,0.5),n(5,3,1),
               n(5,5,0.5),n(5,7,0.5),n(5,8,1),n(5,12,1),n(5,15,1),
               n(5,17,0.5),n(5,19,0.5),n(5,22,1),n(5,24,2),
               n(5,12,1),n(5,0,1),n(0,0,2)] }
  },
  // ========================================================================
  // INTERMEDIATE → ADVANCED — chords, double-stops, blues, jazz, rock
  // Each new step keeps the same 3-part rhythm. Revision steps every 4-5.
  // chord helper: ch(name, [{s,f},...], beats)
  // ========================================================================
  {
    id: "j25", title: "Step 25 — Your first chord: Em", tier: "Open Chords", color: C.green,
    story: "Until now you've played single notes. A chord is multiple strings ringing together — the foundation of rhythm guitar. Em is the easiest, just two fingers.",
    newNotes: [],
    drills: [
      { t: "Strum down", goal: "Strum all six strings — let them ring.",
        phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4)] },
      { t: "Two strums per bar", goal: "Half-note pulse.",
        phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
                 ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2)] },
      { t: "Quarter strums", goal: "One per beat — feel the rhythm.",
        phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1),
                 ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1),
                 ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1),
                 ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1)] },
    ],
    song: { title: "Em Drone Vamp", origin: "Original meditation piece", bpm: 80,
      note: "A simple chord vamp. Let it ring, breathe with it. Rhythm guitar at its purest.",
      tip: "Press just hard enough — too much pressure tires the hand. Listen for buzz; if you hear it, press more on that string.",
      phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
               n(5,0,0.5),n(5,3,0.5),n(4,0,0.5),n(4,3,0.5),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4)] }
  },
  {
    id: "j26", title: "Step 26 — Am, your saddest chord", tier: "Open Chords", color: C.green,
    story: "Am uses three fingers. The minor sound is more melancholy than Em. Mute the 6th string by not strumming it.",
    newNotes: [],
    drills: [
      { t: "Am hold", goal: "All three fingers down, sustain.",
        phrase: [ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],4)] },
      { t: "Em → Am switch", goal: "The hardest part: changing chords.",
        phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
                 ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],2)] },
    ],
    song: { title: "Minor Lament", origin: "Original ballad", bpm: 78,
      note: "Two chords, infinite emotion. Try this rhythm with feeling.",
      tip: "Practice the chord change in slow motion: lift, move, set down. Speed comes from accuracy, not from rushing.",
      phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
               ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],2),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
               ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],2),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4)] }
  },
  {
    id: "j27", title: "Step 27 — D and G open chords", tier: "Open Chords", color: C.brass,
    story: "Two more cornerstones. D is a tight triangle; G stretches your hand wider. Together with Em and Am you can play hundreds of songs.",
    newNotes: [],
    drills: [
      { t: "D chord", goal: "Three fingers, ring on the high E.",
        phrase: [ch("D",[{s:2,f:0},{s:3,f:2},{s:4,f:3},{s:5,f:2}],4)] },
      { t: "G chord", goal: "Big stretch — ring/pinky on the outer strings.",
        phrase: [ch("G",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:3}],4)] },
      { t: "G ↔ D", goal: "The most common chord change in pop.",
        phrase: [ch("G",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:3}],2),
                 ch("D",[{s:2,f:0},{s:3,f:2},{s:4,f:3},{s:5,f:2}],2)] },
    ],
    song: { title: "Pop Vamp in G", origin: "Original — G–D–Em–C feel", bpm: 90,
      note: "The four chords behind countless hits. Once you have these, you're a guitar player.",
      tip: "Look for 'pivot fingers' — when changing chords, a finger that stays in place. Between Em and Am, your 2nd finger never moves.",
      phrase: [ch("G",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:3}],4),
               ch("D",[{s:2,f:0},{s:3,f:2},{s:4,f:3},{s:5,f:2}],4),
               ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
               ch("G",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:3}],4)] }
  },
  // ===== REVISION 1 =====
  {
    id: "j28", title: "★ Revision — Open Position & First Chords", tier: "Revision", color: "#7a5b22",
    story: "Time to consolidate. This piece weaves single-note melodies through chord vamps — exactly the skill real songs demand. No new material, just integration.",
    newNotes: [],
    drills: [
      { t: "Strum + melody", goal: "Strum the chord, then play the melody underneath.",
        phrase: [ch("G",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:3}],2),
                 n(5,3,0.5),n(5,0,0.5),n(4,1,0.5),n(4,3,0.5)] },
      { t: "Bass-and-chord", goal: "Alternating low note then chord — folk style.",
        phrase: [n(0,0,1),ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1),
                 n(0,0,1),ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],1)] },
    ],
    song: { title: "House of the Rising Sun (verse)", origin: "Traditional folk (public domain)", bpm: 84,
      note: "An arpeggiated 6/8 verse. The actual song every guitarist learns — now you can play it.",
      tip: "For arpeggios, let each note ring while you pick the next. Don't lift your fingers off the chord.",
      phrase: [n(1,0,1),n(3,2,1),n(4,1,1),n(5,0,1),
               n(1,0,1),n(3,2,1),n(4,1,1),n(5,0,1),
               n(2,0,1),n(3,2,1),n(4,3,1),n(5,2,1),
               n(2,0,1),n(3,2,1),n(4,3,1),n(5,2,1)] }
  },
  // ===== POWER CHORDS / ROCK =====
  {
    id: "j29", title: "Step 29 — Power chords: rock's secret weapon", tier: "Rock", color: C.ember,
    story: "Two strings, three frets — that's a power chord. Move it anywhere on the neck for an instant rock riff. The notation shows two notes (a 'double-stop') played together.",
    newNotes: [],
    drills: [
      { t: "E5 power chord", goal: "Index on 5th-string fret, ring two frets up.",
        phrase: [ch("E5",[{s:0,f:0},{s:1,f:2}],4)] },
      { t: "Movable shape", goal: "Same shape at frets 3 and 5 (G5 and A5).",
        phrase: [ch("G5",[{s:0,f:3},{s:1,f:5}],2),
                 ch("A5",[{s:0,f:5},{s:1,f:7}],2)] },
      { t: "Punch eighths", goal: "Eight short stabs — staccato.",
        phrase: [ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),
                 ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),
                 ch("G5",[{s:0,f:3},{s:1,f:5}],0.5),ch("G5",[{s:0,f:3},{s:1,f:5}],0.5),
                 ch("A5",[{s:0,f:5},{s:1,f:7}],0.5),ch("A5",[{s:0,f:5},{s:1,f:7}],0.5)] },
    ],
    song: { title: "Power-chord Anthem", origin: "Original — in the style of 80s rock", bpm: 120,
      note: "Switch to Distortion tone! This is what plugged-in rock feels like.",
      tip: "Use palm muting — rest the side of your strumming hand near the bridge for a tight, punchy sound. Lift it for a big open sustain.",
      phrase: [ch("E5",[{s:0,f:0},{s:1,f:2}],1),ch("E5",[{s:0,f:0},{s:1,f:2}],1),
               ch("G5",[{s:0,f:3},{s:1,f:5}],1),ch("A5",[{s:0,f:5},{s:1,f:7}],1),
               ch("E5",[{s:0,f:0},{s:1,f:2}],1),ch("E5",[{s:0,f:0},{s:1,f:2}],1),
               ch("D5",[{s:1,f:5},{s:2,f:7}],1),ch("A5",[{s:0,f:5},{s:1,f:7}],1),
               ch("E5",[{s:0,f:0},{s:1,f:2}],4)] }
  },
  // ===== BLUES =====
  {
    id: "j30", title: "Step 30 — The 12-bar blues form", tier: "Blues", color: "#5b8aa6",
    story: "Blues is the parent language of rock, jazz, and pop. The 12-bar form is its skeleton — three chords (I, IV, V) in a fixed pattern.",
    newNotes: [],
    drills: [
      { t: "Shuffle feel", goal: "Long-short, long-short — the heartbeat of blues.",
        phrase: [n(1,0,0.667),n(1,2,0.333),n(1,0,0.667),n(1,2,0.333),
                 n(1,0,0.667),n(1,2,0.333),n(1,0,0.667),n(1,2,0.333)] },
      { t: "I-IV-V roots", goal: "A-D-E roots on the 5th & 6th strings.",
        phrase: [n(1,0,2),n(2,0,2),n(0,0,4)] },
      { t: "Boogie pattern", goal: "The signature blues bassline.",
        phrase: [n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),
                 n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,5,0.5)] },
    ],
    song: { title: "12-Bar Blues in A", origin: "Original blues study", bpm: 92,
      note: "The shuffle that built rock and roll. Try it on every guitar tone — clean, electric, distorted.",
      tip: "Hardest part of blues: the SWING. Count '1-and-2-and' but make the 'and' come late — like 1...and 2...and. Set Count to Eighths and FEEL the lopsided pulse.",
      phrase: [
        // I (A): 4 bars
        n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),
        n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),
        // IV (D): 2 bars
        n(2,0,0.5),n(2,2,0.5),n(2,4,0.5),n(2,2,0.5),n(2,0,0.5),n(2,2,0.5),n(2,4,0.5),n(2,2,0.5),
        // I: 2 bars
        n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),n(1,0,0.5),n(1,2,0.5),n(1,4,0.5),n(1,2,0.5),
        // V-IV-I-I: 4 bars
        n(0,0,1),n(0,2,1),n(2,0,1),n(2,2,1),
        n(1,0,1),n(1,2,1),n(1,0,1),n(0,5,1),
      ] }
  },
  {
    id: "j31", title: "Step 31 — Blues bends & vibrato", tier: "Blues", color: "#5b8aa6",
    story: "A note that bends and shakes is what makes blues SING. The minor pentatonic at fret 5 is where every guitarist learns to bend.",
    newNotes: [],
    drills: [
      { t: "Target bend", goal: "Bend fret 7 of the G string up to sound like fret 9.",
        phrase: [n(3,7,1),n(3,7,1),n(3,9,2)] },
      { t: "Call and response", goal: "Question phrase, answer phrase.",
        phrase: [n(5,5,0.5),n(5,8,0.5),n(4,5,1), r(0.5),n(4,8,0.5),n(5,5,1)] },
      { t: "Pentatonic descent", goal: "Coming down the box with feeling.",
        phrase: [n(5,8,0.5),n(5,5,0.5),n(4,8,0.5),n(4,5,0.5),n(3,7,0.5),n(3,5,0.5),n(2,7,1)] },
    ],
    song: { title: "Slow Blues Lead", origin: "Original — in the style of B.B. King", bpm: 70,
      note: "Slow, expressive, every note matters. Don't rush — blues is about space.",
      tip: "Bends: push the string sideways (toward the ceiling on top strings) until it sounds like the next note up. Practice bending TO a target note you've already played, so you know when you've arrived.",
      phrase: [n(5,5,1),n(5,8,2),n(4,8,1),
               n(4,5,0.5),n(4,8,0.5),n(5,5,2),r(1),
               n(3,7,1),n(3,5,0.5),n(4,5,0.5),n(4,8,2),
               n(5,5,4)] }
  },
  // ===== JAZZ =====
  {
    id: "j32", title: "Step 32 — Jazz: the ii-V-I", tier: "Jazz", color: "#9b7fb8",
    story: "Jazz runs on two chords that always lead home: ii (Dm7) and V (G7) resolve to I (Cmaj7). It's the most used progression in music.",
    newNotes: [],
    drills: [
      { t: "Dm7 shape", goal: "A 7th chord — four notes for the rich sound.",
        phrase: [ch("Dm7",[{s:2,f:0},{s:3,f:2},{s:4,f:1},{s:5,f:1}],4)] },
      { t: "G7 shape", goal: "The dominant — wants to resolve.",
        phrase: [ch("G7",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:1}],4)] },
      { t: "Cmaj7 shape", goal: "Smooth, dreamy — home.",
        phrase: [ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4)] },
    ],
    song: { title: "ii-V-I in C", origin: "Original — jazz standard form", bpm: 90,
      note: "Two bars each. Listen for the pull: Dm7 tilts toward G7, G7 collapses into Cmaj7.",
      tip: "Jazz chords stretch the hand. If it hurts, lower your thumb on the back of the neck. Practice JUST the chord changes — no rhythm — until they're silent.",
      phrase: [ch("Dm7",[{s:2,f:0},{s:3,f:2},{s:4,f:1},{s:5,f:1}],4),
               ch("G7",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:1}],4),
               ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
               ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4)] }
  },
  {
    id: "j33", title: "Step 33 — Walking bass + comping", tier: "Jazz", color: "#9b7fb8",
    story: "In jazz, the bass walks — one note per beat, smoothly connecting chords. The hardest part is making it sound effortless.",
    newNotes: [],
    drills: [
      { t: "Walking up C", goal: "Quarter-note steps from C to G.",
        phrase: [n(1,3,1),n(1,5,1),n(1,7,1),n(1,10,1)] },
      { t: "Chromatic approach", goal: "Walk INTO the next chord with a half-step.",
        phrase: [n(1,3,1),n(1,5,1),n(1,7,1),n(1,8,1)] },
    ],
    song: { title: "Walking Blues", origin: "Original jazz-blues étude", bpm: 100,
      note: "A walking bass line over a 12-bar blues — the bridge between blues and jazz.",
      tip: "Walking bass tip: end each bar on the ROOT of the next chord, or one half-step away. The ear hears the destination coming.",
      phrase: [n(1,0,1),n(1,2,1),n(1,4,1),n(1,5,1),
               n(2,0,1),n(2,2,1),n(2,4,1),n(2,5,1),
               n(1,0,1),n(1,2,1),n(1,4,1),n(1,7,1),
               n(0,0,1),n(0,3,1),n(1,0,1),n(1,2,1)] }
  },
  // ===== REVISION 2 =====
  {
    id: "j34", title: "★ Revision — Rock, Blues & Jazz integration", tier: "Revision", color: "#7a5b22",
    story: "Three genres, one piece. The same notes serve very different purposes depending on rhythm, articulation, and chord context. Hear it.",
    newNotes: [],
    drills: [
      { t: "Style toggle", goal: "Same notes, different feel each time.",
        phrase: [n(1,0,1),n(1,2,1),n(1,3,1),n(1,5,1)] },
    ],
    song: { title: "Three-Style Medley", origin: "Original composite étude", bpm: 95,
      note: "Bar 1: rock. Bar 2: blues shuffle. Bar 3: jazz walking. One progression, three personalities.",
      tip: "When you can play the same notes in three feels, you understand RHYTHM as more important than pitch.",
      phrase: [
        // rock
        ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),ch("E5",[{s:0,f:0},{s:1,f:2}],0.5),
        ch("G5",[{s:0,f:3},{s:1,f:5}],0.5),ch("A5",[{s:0,f:5},{s:1,f:7}],0.5),
        ch("E5",[{s:0,f:0},{s:1,f:2}],2),
        // blues
        n(1,0,0.667),n(1,2,0.333),n(1,4,0.667),n(1,2,0.333),
        n(2,0,1),n(0,0,1),
        // jazz
        ch("Am7",[{s:1,f:0},{s:2,f:2},{s:3,f:0},{s:4,f:1},{s:5,f:0}],2),
        ch("D7",[{s:1,f:0},{s:2,f:0},{s:3,f:2},{s:4,f:1},{s:5,f:2}],2),
      ] }
  },
  // ===== ADVANCED MELODIC =====
  {
    id: "j35", title: "Step 35 — Double-stops: two-note melodies", tier: "Advanced Melodic", color: "#b06fd6",
    story: "Double-stops are two notes played together as a single melodic voice. They sound bigger than single notes — a country and rock signature.",
    newNotes: [],
    drills: [
      { t: "3rds on top strings", goal: "Two notes a 3rd apart, moving up.",
        phrase: [ch("",[{s:4,f:5},{s:5,f:5}],1),ch("",[{s:4,f:7},{s:5,f:7}],1),
                 ch("",[{s:4,f:8},{s:5,f:8}],1),ch("",[{s:4,f:10},{s:5,f:10}],1)] },
      { t: "6ths sliding", goal: "The country signature sound.",
        phrase: [ch("",[{s:3,f:5},{s:5,f:5}],1),ch("",[{s:3,f:7},{s:5,f:7}],1),
                 ch("",[{s:3,f:9},{s:5,f:9}],2)] },
    ],
    song: { title: "Double-stop Solo", origin: "Original — in the style of Chuck Berry", bpm: 130,
      note: "Pure rock-and-roll lead — the move that defined the genre.",
      tip: "Hardest part: getting both strings to ring cleanly. Use the SIDE of your finger, not the tip, to press across two strings at the same fret.",
      phrase: [ch("",[{s:4,f:8},{s:5,f:8}],0.5),ch("",[{s:4,f:8},{s:5,f:8}],0.5),
               ch("",[{s:4,f:5},{s:5,f:5}],1),
               ch("",[{s:4,f:8},{s:5,f:8}],0.5),ch("",[{s:4,f:7},{s:5,f:7}],0.5),
               ch("",[{s:4,f:5},{s:5,f:5}],1),
               ch("",[{s:4,f:5},{s:5,f:5}],0.5),ch("",[{s:4,f:7},{s:5,f:7}],0.5),
               ch("",[{s:4,f:8},{s:5,f:8}],0.5),ch("",[{s:4,f:10},{s:5,f:10}],0.5),
               ch("",[{s:4,f:8},{s:5,f:8}],4),r(2)] }
  },
  {
    id: "j36", title: "Step 36 — Complex song: Greensleeves", tier: "Advanced Melodic", color: "#b06fd6",
    story: "A 500-year-old melody with sophisticated phrasing in 6/8. This isn't just notes — it's storytelling through dynamics and timing.",
    newNotes: [],
    drills: [
      { t: "Compound time", goal: "6/8 — count '1-2-3-4-5-6' or 'ONE-and-a TWO-and-a'.",
        phrase: [n(3,2,0.5),n(4,1,0.5),n(4,3,0.5),n(5,0,0.5),n(5,1,0.5),n(5,3,0.5)] },
    ],
    song: { title: "Greensleeves", origin: "Anonymous c. 1580 (public domain)", bpm: 75,
      note: "The most famous Renaissance melody — used in countless films and carols (What Child Is This).",
      tip: "This song lives or dies by phrasing. Find the natural sigh in each line: rise on the way up, lean into the highest note, ease off as you descend. Set Count to Sixteenths to feel the subdivision.",
      phrase: [
        n(4,1,1),n(4,3,0.5),n(5,1,1.5),
        n(5,3,1),n(5,1,0.5),n(4,3,1.5),
        n(4,0,1),n(3,2,0.5),n(3,0,1.5),
        n(3,2,1),n(4,0,0.5),n(4,1,1.5),
        n(4,1,1),n(4,3,0.5),n(5,1,1.5),
        n(5,3,1),n(5,5,0.5),n(5,3,1.5),
        n(4,3,1),n(4,0,0.5),n(4,3,1.5),
        n(4,1,3),r(1),
      ,r(3)] }
  },
  // ===== METAL / HARD ROCK =====
  {
    id: "j37", title: "Step 37 — Metal: tritones & dark riffs", tier: "Metal", color: "#7a2a2a",
    story: "The 'devil's interval' — the tritone — defines heavy metal. Combined with palm-muted gallops, it's the language of menace.",
    newNotes: [],
    drills: [
      { t: "Tritone slide", goal: "E to Bb — the dark interval.",
        phrase: [n(0,0,1),n(0,6,1),n(0,0,1),n(0,6,1)] },
      { t: "Gallop", goal: "Eighth + two sixteenths — the metal pulse.",
        phrase: [n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),
                 n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,0,0.5),n(0,0,0.25),n(0,0,0.25)] },
    ],
    song: { title: "Iron Gallop", origin: "Original — in the style of NWOBHM", bpm: 140,
      note: "Switch to Distortion. Palm-mute the low E. This is heavy metal in pure form.",
      tip: "The gallop rhythm is harder than it looks: ONE-and-a TWO-and-a, where 'ONE' is twice as long as 'and-a'. Count Sixteenths and feel which subdivisions get a note.",
      phrase: [
        n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,3,0.5),n(0,5,0.5),
        n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,6,0.5),n(0,5,0.5),
        n(0,0,0.5),n(0,0,0.25),n(0,0,0.25),n(0,3,0.5),n(0,5,0.5),
        n(0,0,0.25),n(0,0,0.25),n(0,3,0.25),n(0,5,0.25),n(0,6,2),r(3),
      ] }
  },
  {
    id: "j38", title: "Step 38 — Alternate picking at speed", tier: "Metal", color: "#7a2a2a",
    story: "Down-up-down-up — alternate picking is the engine of speed. Every metal lead is built on it.",
    newNotes: [],
    drills: [
      { t: "Down-up on one note", goal: "Sixteenths on a single fret. Wrist relaxed.",
        phrase: [n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),
                 n(5,12,0.25),n(5,12,0.25),n(5,12,0.25),n(5,12,0.25)] },
      { t: "Across two strings", goal: "Cross with strict alternation.",
        phrase: [n(5,12,0.25),n(4,13,0.25),n(5,12,0.25),n(4,13,0.25),r(2)] },
    ],
    song: { title: "Shred Étude in E minor", origin: "Original — in the style of neoclassical metal", bpm: 100,
      note: "A descending shred line — start at 50% and inch up. Speed is a byproduct of cleanliness.",
      tip: "Hardest part of shred: keeping each note CLEAR at speed. If notes blur, you're picking too hard. Lighter pick attack = more control.",
      phrase: [
        n(5,15,0.25),n(5,12,0.25),n(4,15,0.25),n(4,12,0.25),
        n(3,14,0.25),n(3,12,0.25),n(2,14,0.25),n(2,12,0.25),
        n(1,14,0.25),n(1,12,0.25),n(0,15,0.25),n(0,12,0.25),
        n(0,12,1),
        n(5,12,0.25),n(5,15,0.25),n(5,17,0.25),n(5,19,0.25),
        n(5,15,2),r(1),
      ] }
  },
  // ===== REVISION 3 =====
  {
    id: "j39", title: "★ Revision — All Skills Combined", tier: "Revision", color: "#7a5b22",
    story: "Final consolidation. A medley that demands single-note melody, chords, double-stops, fast picking, and blues feel — in one continuous piece.",
    newNotes: [],
    drills: [
      { t: "Genre transitions", goal: "Move between styles without breaking tempo.",
        phrase: [ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
                 n(5,5,0.5),n(5,8,0.5),n(4,5,1)] },
    ],
    song: { title: "FretForge Suite", origin: "Original composite piece", bpm: 100,
      note: "Everything you've learned, in one piece. Slow it to 50% and play it cleanly first — then build to tempo.",
      tip: "The mark of a guitarist isn't speed — it's the ability to switch context cleanly. If a transition feels rough, loop just those two bars.",
      phrase: [
        // chord intro
        ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],2),
        ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],2),
        // single-note melody
        n(5,0,1),n(5,3,1),n(4,1,1),n(4,3,1),
        // blues phrase
        n(3,7,1),n(3,5,0.5),n(4,5,0.5),n(4,8,2),
        // double-stop
        ch("",[{s:4,f:5},{s:5,f:5}],1),ch("",[{s:4,f:8},{s:5,f:8}],1),
        // shred fragment
        n(5,12,0.25),n(5,15,0.25),n(5,17,0.25),n(5,19,0.25),n(5,17,2),
        // resolution
        ch("Em",[{s:0,f:0},{s:1,f:2},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
        r(3),
      ] }
  },
  // ========================================================================
  // EXPANSION — more recognizable repertoire across all genres
  // Public-domain songs everyone knows + original riffs in famous styles
  // ========================================================================
  {
    id: "j40", title: "Step 40 — Happy Birthday", tier: "Open Position", color: C.green,
    story: "The most-sung melody in human history. With your open-position notes, you can play it for any birthday party.",
    newNotes: [],
    drills: [
      { t: "Pickup notes", goal: "Two quick notes leading into beat 1.",
        phrase: [n(5,0,0.5),n(5,0,0.5),n(5,1,1),n(5,0,1),n(5,3,2)] },
    ],
    song: { title: "Happy Birthday", origin: "Traditional (public domain)", bpm: 100,
      note: "Now in the public domain since 2016. Watch how the same opening phrase climbs higher each time.",
      tip: "The melody starts BEFORE beat 1 — two pickup notes on beats 3 and 4 of an imaginary previous bar. Count it like 'and-a ONE two three'.",
      phrase: [
        n(5,0,0.5),n(5,0,0.5),n(5,1,1),n(5,0,1),n(5,3,1),
        n(4,1,2),r(2),
        n(5,0,0.5),n(5,0,0.5),n(5,1,1),n(5,0,1),n(4,3,1),
        n(5,3,2),r(2),
      ] }
  },
  {
    id: "j41", title: "Step 41 — Amazing Grace", tier: "Open Position", color: C.green,
    story: "The most beloved hymn ever written, in 3/4 time. Sustained, soulful, pure melody.",
    newNotes: [],
    drills: [
      { t: "Long sustained notes", goal: "Hold each note its full value — no rushing.",
        phrase: [n(4,1,3),n(5,0,3)] },
    ],
    song: { title: "Amazing Grace", origin: "Newton, 1779 (public domain)", bpm: 70,
      note: "A 3/4 hymn — three beats per bar. Let each note breathe.",
      tip: "Sing the words in your head as you play: 'A-MA-zing GRACE'. The accent always falls on beat 1. This is what makes melody feel like speech.",
      phrase: [
        n(4,1,1),n(5,0,2),n(5,3,1),n(5,0,1),n(4,1,1),
        n(4,0,3),
        n(4,1,1),n(5,0,2),n(5,3,1),n(5,0,1),n(5,3,1),
        n(4,1,3),
      ,r(2)] }
  },
  {
    id: "j42", title: "Step 42 — Hammer-ons & pull-offs", tier: "Technique", color: C.brass,
    story: "Two ways to play a note without picking. A hammer-on adds a finger; a pull-off lifts one. They make legato lines flow.",
    newNotes: [],
    drills: [
      { t: "Hammer on", goal: "Pick the open string, then SLAM your finger down — same string sounds the second note.",
        phrase: [n(5,0,1),n(5,3,1),n(5,0,1),n(5,3,1)] },
      { t: "Pull off", goal: "Press fret 3, pick, then PULL the finger off sideways — open string rings.",
        phrase: [n(5,3,1),n(5,0,1),n(5,3,1),n(5,0,1)] },
      { t: "Trill", goal: "Rapid hammer-pull-hammer-pull.",
        phrase: [n(5,5,0.25),n(5,7,0.25),n(5,5,0.25),n(5,7,0.25),
                 n(5,5,0.25),n(5,7,0.25),n(5,5,0.25),n(5,7,0.25),r(2)] },
    ],
    song: { title: "Legato Étude", origin: "Original — flowing melodic study", bpm: 95,
      note: "Pick only the FIRST note of each pair; let the second sound through hammer or pull.",
      tip: "The key to legato is the LEFT hand doing the work. Hammer-on means your fingertip strikes the fretboard with force, like a small hammer. Pull-off snaps the string slightly as it lifts.",
      phrase: [
        n(5,5,0.5),n(5,7,0.5),n(5,5,0.5),n(5,7,0.5),n(5,8,1),n(5,5,1),
        n(4,5,0.5),n(4,8,0.5),n(4,5,0.5),n(4,8,0.5),n(4,10,1),n(4,5,1),
        n(5,5,0.5),n(5,7,0.5),n(5,8,1),n(4,8,0.5),n(4,5,0.5),n(4,8,1),
        n(5,5,4),
      ] }
  },
  {
    id: "j43", title: "Step 43 — Slides: smooth motion", tier: "Technique", color: C.brass,
    story: "A slide moves your finger from one fret to another without lifting. The notes connect like a singer's slur.",
    newNotes: [],
    drills: [
      { t: "Slide up", goal: "Press fret 5, pick, then GLIDE up to fret 7 without lifting.",
        phrase: [n(5,5,2),n(5,7,2)] },
      { t: "Slide down", goal: "Same idea in reverse — fret 9 down to fret 5.",
        phrase: [n(5,9,2),n(5,5,2)] },
      { t: "Slide in & out", goal: "Slide into the target, slide out at the end.",
        phrase: [n(5,3,0.5),n(5,5,2),n(5,3,1.5)] },
    ],
    song: { title: "Sliding Blues", origin: "Original — slide-heavy blues line", bpm: 80,
      note: "Slides are the vocal quality of guitar — they let one note bleed into the next.",
      tip: "Don't lift the finger during a slide — only the pressure. If you lift, you'll hear two distinct notes instead of one connected gesture.",
      phrase: [
        n(5,5,1),n(5,7,1),n(5,8,2),
        n(3,5,1),n(3,7,2),n(4,5,1),
        n(5,8,1),n(5,5,1),n(4,8,2),
        n(5,5,4),
      ] }
  },
  // ===== FOLK / CLASSICAL CLASSICS =====
  {
    id: "j44", title: "Step 44 — Twinkle, Twinkle Little Star", tier: "Folk Classics", color: C.green,
    story: "Mozart wrote variations on this tune. Two-bar phrases, simple shape — perfect for ear training.",
    newNotes: [],
    drills: [
      { t: "Up-and-leap", goal: "Two of the same note, then a leap up.",
        phrase: [n(2,0,1),n(2,0,1),n(4,0,1),n(4,0,1)] },
    ],
    song: { title: "Twinkle, Twinkle Little Star", origin: "Traditional, c.1761 (public domain)", bpm: 100,
      note: "Mozart wrote 12 variations on this tune. Master the simple version before getting fancy.",
      tip: "The hardest part is keeping each note EQUAL in length and volume. Beginners rush; aim for boring evenness first.",
      phrase: [
        n(2,0,1),n(2,0,1),n(4,0,1),n(4,0,1),
        n(4,1,1),n(4,1,1),n(4,0,2),
        n(4,3,1),n(4,3,1),n(4,1,1),n(4,1,1),
        n(3,2,1),n(3,2,1),n(3,0,2),
      ] }
  },
  {
    id: "j45", title: "Step 45 — London Bridge", tier: "Folk Classics", color: C.green,
    story: "An English nursery song with surprising sophistication — uses notes across three strings.",
    newNotes: [],
    drills: [
      { t: "Three-string range", goal: "Move between strings 2, 3, and 4.",
        phrase: [n(2,2,1),n(3,0,1),n(3,2,1),n(4,0,1)] },
    ],
    song: { title: "London Bridge Is Falling Down", origin: "Traditional English (public domain)", bpm: 105,
      note: "A bouncy melody where the same tune repeats with small variations.",
      tip: "Spot the REPEATS — most folk songs are 'AABA' (phrase, phrase, different, phrase). Recognizing patterns lets you learn 60% of a song instantly.",
      phrase: [
        n(2,2,1),n(3,2,0.5),n(3,0,0.5),n(2,2,1),n(2,0,1),
        n(3,0,2),n(2,2,1),n(3,0,1),
        n(2,2,1),n(2,0,1),n(2,2,2),
        n(3,0,1),n(2,2,1),n(2,0,2),
      ] }
  },
  {
    id: "j46", title: "Step 46 — Frère Jacques (Brother John)", tier: "Folk Classics", color: C.green,
    story: "A 17th-century French round. Four phrases, each repeated. Once you learn one, you've learned the whole song.",
    newNotes: [],
    drills: [
      { t: "First phrase", goal: "Just the opening — four notes ascending then descending.",
        phrase: [n(3,0,1),n(3,2,1),n(4,1,1),n(3,0,1)] },
    ],
    song: { title: "Frère Jacques", origin: "Traditional French, 17th c. (public domain)", bpm: 110,
      note: "Every phrase is sung twice. Memorize one bar = memorize two. A round means it can be sung against itself in canon.",
      tip: "Practice each pair of bars to PERFECTION before moving on. Don't tolerate any wobble — repetition + correction is how the brain learns.",
      phrase: [
        n(3,0,1),n(3,2,1),n(4,1,1),n(3,0,1),
        n(3,0,1),n(3,2,1),n(4,1,1),n(3,0,1),
        n(4,1,1),n(4,3,1),n(5,0,2),
        n(4,1,1),n(4,3,1),n(5,0,2),
      ] }
  },
  {
    id: "j47", title: "Step 47 — Auld Lang Syne", tier: "Folk Classics", color: C.brass,
    story: "Robert Burns's New Year's classic — Scottish, soulful, and full of unexpected octave jumps that teach you to hear bigger intervals.",
    newNotes: [],
    drills: [
      { t: "Octave leap", goal: "From the 3rd string to the 1st — the same letter, an octave higher.",
        phrase: [n(3,2,2),n(5,5,2)] },
    ],
    song: { title: "Auld Lang Syne", origin: "Burns / Traditional Scottish (public domain)", bpm: 80,
      note: "Sung on New Year's Eve around the world. The melody is built from leaps, not steps — making it instantly memorable.",
      tip: "Wide leaps are easier when you AIM with your ear before your finger. Sing the next note in your head before you play it; the hand follows the imagination.",
      phrase: [
        n(3,0,1),n(3,2,1.5),n(3,0,0.5),n(3,2,1),n(4,1,1),
        n(3,0,1),n(3,2,1),n(4,1,1),n(4,3,1),
        n(5,0,2),n(5,0,1),n(4,1,1),
        n(3,2,3),r(1),
      ,r(3)] }
  },
  // ===== CLASSICAL =====
  {
    id: "j48", title: "Step 48 — Bach: Minuet in G", tier: "Classical", color: C.ember,
    story: "A 300-year-old piece by J.S. Bach that has trained generations of musicians. Refined, intricate, and yet playable in open position.",
    newNotes: [],
    drills: [
      { t: "3/4 dance pulse", goal: "Three beats — ONE-two-three, ONE-two-three.",
        phrase: [n(2,0,1),n(3,2,1),n(4,0,1)] },
    ],
    song: { title: "Minuet in G (excerpt)", origin: "Bach, c.1725 (public domain)", bpm: 100,
      note: "From the Notebook for Anna Magdalena Bach. The opening 4 bars of one of the most-loved pieces in all classical guitar.",
      tip: "Classical music demands EXACT note lengths — no holding notes longer 'because they sound good'. Listen and obey the page.",
      phrase: [
        n(4,3,2),n(5,0,1),n(5,1,1),n(5,3,1),n(5,0,1),
        n(4,3,1),n(4,1,1),n(4,0,1),n(3,2,1),n(4,0,1),n(4,1,1),
        n(4,3,3),
      ,r(1)] }
  },
  {
    id: "j49", title: "Step 49 — Beethoven: Für Elise (opening)", tier: "Classical", color: C.ember,
    story: "Probably the most recognized piano piece in history. The opening sits beautifully on guitar.",
    newNotes: [],
    drills: [
      { t: "The famous lick", goal: "E-D#-E-D#-E — a half-step trill.",
        phrase: [n(5,12,0.5),n(5,11,0.5),n(5,12,0.5),n(5,11,0.5),n(5,12,0.5),r(1.5)] },
    ],
    song: { title: "Für Elise (opening)", origin: "Beethoven, 1810 (public domain)", bpm: 80,
      note: "The first phrase — the part everyone hums. Played in the 9th–12th fret range.",
      tip: "The half-step trill (E to D#) is the heart of this melody. Practice it slowly with strict alternation between fingers 2 and 1.",
      phrase: [
        n(5,12,0.5),n(5,11,0.5),n(5,12,0.5),n(5,11,0.5),n(5,12,0.5),n(5,7,0.5),n(5,10,0.5),n(5,8,0.5),
        n(4,5,1),r(0.5),n(4,1,0.5),n(4,5,0.5),n(4,8,0.5),
        n(5,7,1),r(0.5),n(4,5,0.5),n(4,8,0.5),n(5,7,0.5),
        n(5,12,4),
      ,r(2)] }
  },
  // ===== ROCK ICONS (original riffs in the style of) =====
  {
    id: "j50", title: "Step 50 — Surf-rock signature", tier: "Rock Eras", color: C.ember,
    story: "Wet, twangy guitar on the bottom strings — the sound of 1960s California surf-rock. Tremolo picking and dive-bend feel.",
    newNotes: [],
    drills: [
      { t: "Tremolo (rapid picking)", goal: "Fast down-up-down-up on a single note.",
        phrase: [n(1,0,0.25),n(1,0,0.25),n(1,0,0.25),n(1,0,0.25),
                 n(1,0,0.25),n(1,0,0.25),n(1,0,0.25),n(1,0,0.25),r(2)] },
    ],
    song: { title: "Surfin' Tide", origin: "Original — in the style of 1960s surf rock", bpm: 140,
      note: "Switch to the clean electric tone with some reverb in your head. Picture a beach.",
      tip: "Tremolo picking sounds best when EACH stroke is the same volume. Practice with the metronome counting eighths — pick on every count.",
      phrase: [
        n(1,0,0.25),n(1,0,0.25),n(1,3,0.25),n(1,5,0.25),n(1,3,0.25),n(1,0,0.25),n(1,3,0.5),
        n(1,5,0.25),n(1,5,0.25),n(1,7,0.25),n(1,8,0.25),n(1,7,0.25),n(1,5,0.25),n(1,3,0.5),
        n(1,0,0.5),n(1,3,0.5),n(1,5,1),n(1,3,0.5),n(1,0,0.5),
        n(1,0,4),
      ,r(1)] }
  },
  {
    id: "j51", title: "Step 51 — Country-style chicken pickin'", tier: "Country", color: C.brass,
    story: "Country guitar is built on double-stops, bends, and a relentless eighth-note pulse. Tight, snappy, joyful.",
    newNotes: [],
    drills: [
      { t: "Double-stop 3rds", goal: "Two strings, a 3rd apart, moving up.",
        phrase: [ch("",[{s:4,f:5},{s:5,f:5}],1),ch("",[{s:4,f:7},{s:5,f:7}],1),ch("",[{s:4,f:8},{s:5,f:8}],1),r(1)] },
    ],
    song: { title: "Country Picker", origin: "Original — in the style of Bakersfield country", bpm: 130,
      note: "Tight eighths, double-stops, and a sense of forward motion. Use a clean tone.",
      tip: "Country picking lives or dies on RIGHT-hand precision. Each note should feel like a tiny pop. Use a pick AND your middle finger together (hybrid picking) for two strings at once.",
      phrase: [
        n(1,3,0.5),n(2,2,0.5),n(2,0,0.5),n(3,0,0.5),
        ch("",[{s:4,f:5},{s:5,f:5}],0.5),ch("",[{s:4,f:7},{s:5,f:7}],0.5),
        ch("",[{s:4,f:8},{s:5,f:8}],1),
        n(3,4,0.5),n(3,2,0.5),n(2,5,1),n(1,3,2),
      ] }
  },
  {
    id: "j52", title: "Step 52 — Reggae upstroke skank", tier: "Reggae", color: "#4d8c5b",
    story: "Reggae flips the rhythm — the chord stab lands on the OFF-beats (the 'and' of each beat). Sparse, deep, hypnotic.",
    newNotes: [],
    drills: [
      { t: "Upstrokes only", goal: "Rest on beats 1 and 3, chord on 2 and 4.",
        phrase: [r(1),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],1),
                 r(1),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],1)] },
    ],
    song: { title: "Off-beat Groove", origin: "Original — in the style of reggae", bpm: 80,
      note: "The downbeats are silent. The chord lives ON the 'and'. Set Count to Eighths and feel it.",
      tip: "Mute the chord IMMEDIATELY after each stab — touch the strings with your fretting hand to kill the ring. Sustain is the enemy of skank.",
      phrase: [
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
        r(0.5),ch("Dm",[{s:2,f:0},{s:3,f:2},{s:4,f:3},{s:5,f:1}],0.5),
        r(0.5),ch("Dm",[{s:2,f:0},{s:3,f:2},{s:4,f:3},{s:5,f:1}],0.5),
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
        r(0.5),ch("Am",[{s:1,f:0},{s:2,f:2},{s:3,f:2},{s:4,f:1},{s:5,f:0}],0.5),
      ] }
  },
  {
    id: "j53", title: "Step 53 — Funk: 16th-note rhythm", tier: "Funk", color: "#c97e3a",
    story: "Funk is the gospel of rhythm. Every sixteenth-note slot matters — some have chords, others are muted ghost-strokes.",
    newNotes: [],
    drills: [
      { t: "16th feel", goal: "1 e & a 2 e & a — strike on selected subdivisions only.",
        phrase: [n(3,2,0.25),r(0.25),n(3,2,0.25),r(0.25),
                 n(3,2,0.25),r(0.25),n(3,2,0.25),r(0.25),
                 n(3,2,0.25),r(0.25),n(3,2,0.25),r(0.25),
                 n(3,2,0.25),n(3,2,0.25),n(3,2,0.25),r(0.25)] },
    ],
    song: { title: "Funk Strut", origin: "Original — in the style of 70s funk", bpm: 100,
      note: "Set Count to Sixteenths and SHOW counts. The whole song is about which 16th-note positions are filled.",
      tip: "The hardest part of funk: the SPACE. Players spend years learning what NOT to play. Mute, mute, mute, then HIT — the contrast is the groove.",
      phrase: [
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),r(0.25),
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),r(0.25),
        r(0.25),ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.5),
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),r(0.25),
        r(0.5),
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],0.25),
        ch("E9",[{s:1,f:7},{s:2,f:6},{s:3,f:7},{s:4,f:7}],2),
      ,r(2.5)] }
  },
  // ===== JAZZ STANDARDS =====
  {
    id: "j54", title: "Step 54 — Jazz: extended chord voicings", tier: "Jazz", color: "#9b7fb8",
    story: "Jazz chords add notes beyond the basic triad — 7ths, 9ths, 13ths — creating that rich, hazy sound.",
    newNotes: [],
    drills: [
      { t: "Drop-2 voicing", goal: "Four-note jazz chord on strings 2-5.",
        phrase: [ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0}],4)] },
      { t: "Cycle of 5ths", goal: "Move the same shape down by 4 frets.",
        phrase: [ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0}],2),
                 ch("Fmaj7",[{s:1,f:8},{s:2,f:7},{s:3,f:5},{s:4,f:5}],2)] },
    ],
    song: { title: "Standards Comp", origin: "Original jazz changes", bpm: 95,
      note: "A vi-ii-V-I progression — the engine of jazz standards from 'Autumn Leaves' to 'All the Things You Are'.",
      tip: "Jazz chord changes are smoother when you find the COMMON NOTES between chords. Don't move what doesn't need to move.",
      phrase: [
        ch("Am7",[{s:1,f:0},{s:2,f:2},{s:3,f:0},{s:4,f:1},{s:5,f:0}],4),
        ch("Dm7",[{s:2,f:0},{s:3,f:2},{s:4,f:1},{s:5,f:1}],4),
        ch("G7",[{s:0,f:3},{s:1,f:2},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:1}],4),
        ch("Cmaj7",[{s:1,f:3},{s:2,f:2},{s:3,f:0},{s:4,f:0},{s:5,f:0}],4),
      ] }
  },
  // ===== METAL =====
  {
    id: "j55", title: "Step 55 — Drop tuning sound (in standard)", tier: "Metal", color: "#7a2a2a",
    story: "Real metal often uses Drop-D tuning, but we'll simulate the sound here in standard tuning, on the low E string.",
    newNotes: [],
    drills: [
      { t: "Open-fifth power chord", goal: "Three-note power chord on the lowest strings.",
        phrase: [ch("E5",[{s:0,f:0},{s:1,f:2},{s:2,f:2}],4)] },
    ],
    song: { title: "Doom Riff", origin: "Original — in the style of stoner/doom metal", bpm: 75,
      note: "Slow, crushing, distorted. Each chord rings out for ages.",
      tip: "At slow tempos, EVERY string in the chord must speak — there's nowhere to hide. Strum slowly enough to hear all three notes clearly.",
      phrase: [
        ch("E5",[{s:0,f:0},{s:1,f:2},{s:2,f:2}],4),
        ch("G5",[{s:0,f:3},{s:1,f:5},{s:2,f:5}],2),
        ch("F5",[{s:0,f:1},{s:1,f:3},{s:2,f:3}],2),
        ch("E5",[{s:0,f:0},{s:1,f:2},{s:2,f:2}],4),
        ch("Bb5",[{s:0,f:6},{s:1,f:8},{s:2,f:8}],2),
        ch("A5",[{s:0,f:5},{s:1,f:7},{s:2,f:7}],2),
      ] }
  },
  {
    id: "j56", title: "Step 56 — Sweep picking arpeggios", tier: "Metal", color: "#7a2a2a",
    story: "An advanced shred technique. The pick 'sweeps' across multiple strings in one motion, sounding the arpeggio of a chord.",
    newNotes: [],
    drills: [
      { t: "Five-string sweep", goal: "Down-down-down-down-down across strings — like rolling a chord.",
        phrase: [n(0,12,0.25),n(1,14,0.25),n(2,14,0.25),n(3,13,0.25),n(4,15,0.25),n(5,12,0.75),r(1.75)] },
    ],
    song: { title: "Sweep Étude", origin: "Original neoclassical shred", bpm: 90,
      note: "The hardest technique in the journey. Slow it to 40% — sweeps fall apart when rushed.",
      tip: "Critical: only ONE note should ring at a time. Mute each string the instant the next note sounds, using the side of your fretting finger as it rolls to the next string.",
      phrase: [
        n(0,12,0.25),n(1,14,0.25),n(2,14,0.25),n(3,13,0.25),n(4,15,0.25),n(5,12,0.75),
        n(5,12,0.25),n(4,15,0.25),n(3,13,0.25),n(2,14,0.25),n(1,14,0.25),n(0,12,0.75),
        n(0,12,4),
      ] }
  },
  // ===== REVISION 4 (final) =====
  {
    id: "j57", title: "★ Revision — Five-genre showcase", tier: "Revision", color: "#7a5b22",
    story: "One bar each: classical, blues, jazz, rock, metal. The same instrument, five voices.",
    newNotes: [],
    drills: [
      { t: "Style sampler", goal: "Each bar a different language.",
        phrase: [n(4,3,1),n(5,0,1),n(5,3,1),n(4,3,1)] },
    ],
    song: { title: "Five Languages", origin: "Original showcase étude", bpm: 92,
      note: "When you can articulate FIVE different styles fluently, you're not just a guitarist — you're a musician.",
      tip: "After mastering this, the journey continues forever: every song you hear is now a target you can decode by ear.",
      phrase: [
        // classical
        n(4,3,1),n(5,0,1),n(5,1,1),n(5,3,1),
        // blues
        n(3,7,1),n(3,5,0.5),n(4,5,0.5),n(4,8,2),
        // jazz
        ch("Dm7",[{s:2,f:0},{s:3,f:2},{s:4,f:1},{s:5,f:1}],2),
        ch("G7",[{s:0,f:3},{s:1,f:0},{s:2,f:0},{s:3,f:0},{s:4,f:0},{s:5,f:1}],2),
        // rock
        ch("E5",[{s:0,f:0},{s:1,f:2}],1),ch("G5",[{s:0,f:3},{s:1,f:5}],1),
        ch("A5",[{s:0,f:5},{s:1,f:7}],1),ch("E5",[{s:0,f:0},{s:1,f:2}],1),
        // metal
        n(0,0,0.25),n(0,0,0.25),n(0,3,0.25),n(0,5,0.25),
        n(0,0,0.25),n(0,0,0.25),n(0,6,0.5),
        n(0,0,2),
      ] }
  },
  {
    id: "j58", title: "Step 58 — Ode to Joy in full", tier: "Capstone", color: "#e8b85a",
    story: "You learned the opening of Ode to Joy back in Step 5. Now play the complete theme — every phrase, every variation.",
    newNotes: [],
    drills: [
      { t: "Final cadence", goal: "Practice the ending so it lands.",
        phrase: [n(5,3,1),n(4,3,1),n(4,1,1),n(4,0,2)] },
    ],
    song: { title: "Ode to Joy (complete)", origin: "Beethoven (public domain)", bpm: 100,
      note: "The full theme. Notice how he repeats nearly every phrase — but the last bar of each pair is different. That's how 8 bars can feel like infinity.",
      tip: "Play it through ONCE without stopping for any mistake. Marking errors and continuing is what real performance is.",
      phrase: [
        n(4,1,1),n(4,1,1),n(4,3,1),n(5,0,1),
        n(5,0,1),n(4,3,1),n(4,1,1),n(4,0,1),
        n(3,2,1),n(3,2,1),n(4,0,1),n(4,1,1),
        n(4,1,1.5),n(4,0,0.5),n(4,0,2),
        n(4,1,1),n(4,1,1),n(4,3,1),n(5,0,1),
        n(5,0,1),n(4,3,1),n(4,1,1),n(4,0,1),
        n(3,2,1),n(3,2,1),n(4,0,1),n(3,2,1),
        n(3,0,2),r(2),
      ] }
  },

];


// =====================================================================
// PITCH DETECTOR — autocorrelation-based fundamental frequency detection.
// Works well for guitar in the 65–1200 Hz range. Returns the detected
// MIDI note (or null) and a confidence score for each analysis window.
// =====================================================================
function detectPitch(buf, sampleRate) {
  const SIZE = buf.length;
  // RMS - reject if too quiet
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.012) return { midi: null, conf: 0, rms };

  // Trim leading/trailing silence
  let r1 = 0, r2 = SIZE - 1, thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buf[i]) < thres) { r1 = i; break; }
  for (let i = 1; i < SIZE / 2; i++) if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break; }
  const arr = buf.slice(r1, r2);
  const N = arr.length;

  // Autocorrelation (sum of products) — standard fundamental detector
  const c = new Float32Array(N);
  for (let lag = 0; lag < N; lag++) {
    let s = 0;
    for (let i = 0; i < N - lag; i++) s += arr[i] * arr[i + lag];
    c[lag] = s;
  }
  // First trough then peak (skip lag 0)
  let d = 0;
  while (d < N - 1 && c[d] > c[d + 1]) d++;
  let max = -1, maxIdx = -1;
  for (let i = d; i < N; i++) if (c[i] > max) { max = c[i]; maxIdx = i; }
  if (maxIdx < 1) return { midi: null, conf: 0, rms };

  // Parabolic interpolation for sub-sample period
  let T0 = maxIdx;
  const x1 = c[T0 - 1] || 0, x2 = c[T0] || 0, x3 = c[T0 + 1] || 0;
  const a = (x1 + x3 - 2 * x2) / 2;
  const b = (x3 - x1) / 2;
  if (a) T0 = T0 - b / (2 * a);

  const freq = sampleRate / T0;
  if (freq < 60 || freq > 1400) return { midi: null, conf: 0, rms };
  const midi = Math.round(12 * Math.log2(freq / 440) + 69);
  // confidence: how peaked the autocorr maximum is vs neighbors
  const conf = Math.min(1, max / (c[0] || 1));
  return { midi, conf, rms, freq };
}

function useListener() {
  const ctx = React.useRef(null);
  const analyser = React.useRef(null);
  const stream = React.useRef(null);
  const buf = React.useRef(null);
  const [armed, setArmed] = React.useState(false);
  const [level, setLevel] = React.useState(0);
  const rafRef = React.useRef(null);

  const arm = async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      stream.current = s;
      const c = new (window.AudioContext || window.webkitAudioContext)();
      const src = c.createMediaStreamSource(s);
      const an = c.createAnalyser();
      an.fftSize = 2048;
      src.connect(an);
      ctx.current = c;
      analyser.current = an;
      buf.current = new Float32Array(an.fftSize);
      setArmed(true);
      const loop = () => {
        if (!analyser.current) return;
        analyser.current.getFloatTimeDomainData(buf.current);
        let peak = 0;
        for (let i = 0; i < buf.current.length; i++)
          peak = Math.max(peak, Math.abs(buf.current[i]));
        setLevel(Math.min(100, peak * 200));
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();
      return true;
    } catch (e) {
      return false;
    }
  };

  const sample = () => {
    if (!analyser.current || !buf.current) return { midi: null, conf: 0 };
    analyser.current.getFloatTimeDomainData(buf.current);
    return detectPitch(buf.current, ctx.current.sampleRate);
  };

  const disarm = () => {
    cancelAnimationFrame(rafRef.current);
    if (stream.current) stream.current.getTracks().forEach((t) => t.stop());
    if (ctx.current) ctx.current.close();
    ctx.current = null; analyser.current = null; stream.current = null;
    setArmed(false); setLevel(0);
  };

  React.useEffect(() => () => disarm(), []);
  return { arm, disarm, sample, armed, level };
}

// =====================================================================
// SCORED PLAYBACK — plays the phrase as a reference (or silent) while
// listening for the learner. For each note, checks pitch (any octave) and
// timing within a tolerance window, awards points.
// =====================================================================
function ScoredPlayback({ phrase, bpm, listener, tone, onDone }) {
  const [phase, setPhase] = React.useState("idle"); // idle | countin | run | done
  const [activeIdx, setActiveIdx] = React.useState(-1);
  const [hits, setHits] = React.useState([]); // per-note: {hit, early, late, pitchOk, timeMs}
  const [points, setPoints] = React.useState(0);
  const [combo, setCombo] = React.useState(0);
  const [detected, setDetected] = React.useState(null);
  const samplerRef = React.useRef(null);
  const timeoutsRef = React.useRef([]);
  const startedAtRef = React.useRef(0);

  const beatMs = 60000 / bpm;
  const totalBeats = phrase.reduce((a, e) => a + e.b, 0);

  const stop = () => {
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    if (samplerRef.current) { clearInterval(samplerRef.current); samplerRef.current = null; }
    setPhase("idle"); setActiveIdx(-1);
    unregisterActivePlayer(stop);
  };

  const begin = () => {
    registerActivePlayer(stop);
    setHits([]); setPoints(0); setCombo(0);
    setPhase("countin");
    // 4-beat countin
    [0,1,2,3].forEach((i) => {
      timeoutsRef.current.push(setTimeout(() => {
        if (tone) tone(73, 0.08, 0, "electric"); // metronome blip
      }, i * beatMs));
    });
    timeoutsRef.current.push(setTimeout(runPhrase, 4 * beatMs));
  };

  const runPhrase = () => {
    setPhase("run");
    const expectedTimes = []; // ms relative to start, per note (excluding rests)
    let acc = 0;
    phrase.forEach((e, i) => {
      const at = acc * beatMs;
      timeoutsRef.current.push(setTimeout(() => {
        setActiveIdx(i);
        if (!e.rest && tone) tone(sbMidi(e.s, e.f), Math.min(e.b * beatMs / 1200, 1));
      }, at));
      if (!e.rest) expectedTimes.push({ idx: i, at, midi: sbMidi(e.s, e.f) });
      acc += e.b;
    });
    startedAtRef.current = performance.now();

    // Tracking arrays
    const recorded = expectedTimes.map(() => null);
    const TOL = Math.min(220, beatMs * 0.55); // half-beat tolerance, capped

    // Sample microphone at ~50Hz
    samplerRef.current = setInterval(() => {
      const p = listener.sample();
      setDetected(p && p.midi != null ? p : null);
      if (!p || p.midi == null || p.conf < 0.5) return;
      const t = performance.now() - startedAtRef.current;
      // Find any expected note within tolerance whose pitch matches (any octave)
      for (let k = 0; k < expectedTimes.length; k++) {
        if (recorded[k]) continue;
        const exp = expectedTimes[k];
        const dt = Math.abs(t - exp.at);
        if (dt > TOL) continue;
        const pitchOk = ((p.midi - exp.midi) % 12 + 12) % 12 === 0;
        if (pitchOk) {
          recorded[k] = { hit: true, dt: t - exp.at, midi: p.midi };
          break;
        }
      }
    }, 20);

    // End-of-phrase scoring
    timeoutsRef.current.push(setTimeout(() => {
      clearInterval(samplerRef.current); samplerRef.current = null;
      let pts = 0, comboMax = 0, curCombo = 0;
      const result = expectedTimes.map((exp, k) => {
        const r = recorded[k];
        if (!r) { curCombo = 0; return { hit: false, idx: exp.idx }; }
        const dt = Math.abs(r.dt);
        // Scoring: 100 perfect, 70 great, 40 ok
        let p = 40;
        if (dt < TOL * 0.3) p = 100;
        else if (dt < TOL * 0.6) p = 70;
        pts += p; curCombo++; comboMax = Math.max(comboMax, curCombo);
        return { hit: true, idx: exp.idx, dt: r.dt, points: p };
      });
      setHits(result); setPoints(pts); setCombo(comboMax);
      setActiveIdx(-1); setPhase("done");
      if (onDone) onDone({ points: pts, total: expectedTimes.length, comboMax });
    }, totalBeats * beatMs + 250));
  };

  React.useEffect(() => () => stop(), []);

  if (!listener.armed) {
    return (
      <div style={S.dojoPanel}>
        <p style={S.dojoPrompt}>
          Plug your guitar into your PC (audio interface, USB, or just use the mic in
          front of an acoustic) and connect the input. The detector will listen
          while you play and grade both pitch and timing.
        </p>
        <button className="cta" style={S.cta} onClick={listener.arm}>
          🎙 Connect guitar input
        </button>
      </div>
    );
  }

  const accuracy = phase === "done" && hits.length
    ? Math.round((hits.filter((h) => h.hit).length / hits.length) * 100)
    : null;

  return (
    <div style={S.dojoPanel}>
      <div style={S.runHud}>
        <span style={{ color: C.green }}>
          🎙 Listening · level {Math.round(listener.level)}%
          {detected && detected.midi != null && (
            <span style={{ marginLeft: 10, color: C.brassHi }}>
              heard: {sbName(detected.midi)} ({Math.round(detected.freq)} Hz)
            </span>
          )}
        </span>
        {phase === "run" && (
          <span style={{ color: C.brassHi, fontVariantNumeric: "tabular-nums" }}>
            {points} pts · {combo}× combo
          </span>
        )}
      </div>

      <div style={{ background: "#f6efe0", borderRadius: 10, padding: "6px 8px", marginBottom: 12 }}>
        <TabStaff phrase={phrase} keySig={KEYS[0]} ts={[4, 4]} activeIdx={activeIdx} />
      </div>

      {phase === "idle" && (
        <button className="cta" style={S.cta} onClick={begin}>
          ▶ Start scored run (with 4-beat count-in)
        </button>
      )}
      {phase === "countin" && (
        <div style={{ color: C.brassHi, fontSize: 18, textAlign: "center" }}>
          Count in… 1 · 2 · 3 · 4
        </div>
      )}
      {phase === "run" && (
        <button className="cta-ghost" style={S.ctaGhost} onClick={stop}>■ Stop</button>
      )}
      {phase === "done" && (
        <div style={S.runResult}>
          <div style={{ fontSize: 56, fontFamily: FONT_DISPLAY, color: C.brassHi }}>{points}</div>
          <div style={{ color: C.dim, letterSpacing: 2, fontSize: 12 }}>POINTS</div>
          <div style={S.runStatsRow}>
            <div><b style={{ color: C.green }}>{accuracy}%</b>
              <div style={S.runStatLbl}>accuracy</div></div>
            <div><b style={{ color: C.brass }}>{combo}×</b>
              <div style={S.runStatLbl}>best combo</div></div>
            <div><b style={{ color: C.ember }}>{hits.filter((h) => h.hit).length}/{hits.length}</b>
              <div style={S.runStatLbl}>notes</div></div>
          </div>
          <button className="cta" style={{ ...S.cta, marginTop: 18 }} onClick={begin}>
            ↻ Try again
          </button>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// CountTutorial — explains a new rhythmic subdivision before the learner
// meets it in an exercise. Renders a small demo phrase with showCounts on.
// =====================================================================
const COUNT_TUTORIALS = {
  eighth: {
    title: "New rhythm: eighth notes (the '&')",
    intro: "Eighth notes split each beat in half. You count them as '1 and 2 and 3 and 4 and' — the '&' is the new sound, exactly halfway between each main beat.",
    tips: [
      "Tap your foot ONLY on the numbers. The '&' falls on the lift.",
      "Set Show Counts ON below and watch the '&' light up between numbers.",
    ],
    demo: [{s:5,f:0,b:0.5},{s:5,f:0,b:0.5},{s:5,f:0,b:0.5},{s:5,f:0,b:0.5},
           {s:5,f:0,b:0.5},{s:5,f:0,b:0.5},{s:5,f:0,b:0.5},{s:5,f:0,b:0.5}],
  },
  sixteenth: {
    title: "New rhythm: sixteenth notes ('1 e & a')",
    intro: "Sixteenth notes split each beat into FOUR. The count is '1 e & a 2 e & a' — four syllables per beat. The '&' is still halfway; 'e' and 'a' fill the quarters in between.",
    tips: [
      "Say it out loud SLOWLY first: 1 — e — and — a — 2 — e — and — a.",
      "Keep your foot on the numbers; sixteenths only change what's BETWEEN them.",
      "If you can't say it, you can't play it. Master the mouth before the hands.",
    ],
    demo: [{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},
           {s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},
           {s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},
           {s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25},{s:5,f:0,b:0.25}],
  },
  triplet: {
    title: "New rhythm: triplets ('1 trip let')",
    intro: "A triplet packs THREE evenly-spaced notes into one beat instead of two. The count is '1 trip let 2 trip let' — say it like 'tri-puh-let' but smooth.",
    tips: [
      "Triplets feel different — rolling, circular, never lopsided.",
      "Practice saying '1 trip let 2 trip let' aloud BEFORE playing. The mouth leads the hand.",
    ],
    demo: [{s:5,f:0,b:1/3},{s:5,f:0,b:1/3},{s:5,f:0,b:1/3},
           {s:5,f:0,b:1/3},{s:5,f:0,b:1/3},{s:5,f:0,b:1/3},
           {s:5,f:0,b:1/3},{s:5,f:0,b:1/3},{s:5,f:0,b:1/3},
           {s:5,f:0,b:1/3},{s:5,f:0,b:1/3},{s:5,f:0,b:1/3}],
  },
};

function CountTutorial({ pattern, tone }) {
  const t = COUNT_TUTORIALS[pattern];
  if (!t) return null;
  return (
    <div style={{
      background: "rgba(232,184,90,0.08)", border: `2px solid ${C.brassHi}`,
      borderRadius: 14, padding: 18, marginTop: 6,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <span style={{ fontSize: 22 }}>📚</span>
        <h4 style={{ ...S.labH, fontSize: 18, color: C.brassHi, margin: 0 }}>{t.title}</h4>
      </div>
      <p style={{ color: C.ink, lineHeight: 1.6, fontSize: 14, margin: "0 0 10px" }}>{t.intro}</p>
      <ul style={{ color: C.dim, fontSize: 13, lineHeight: 1.6, margin: "0 0 12px", paddingLeft: 18 }}>
        {t.tips.map((tip, i) => <li key={i}>{tip}</li>)}
      </ul>
      <div style={{ color: C.brassHi, fontSize: 12, marginBottom: 6, fontWeight: 600 }}>
        ▶ Try this — open E only, in the new rhythm. Counts are shown below.
      </div>
      <TransportPlayer phrase={t.demo} ts={[4, 4]} keyIdx={0}
        bpm={pattern === "sixteenth" ? 55 : 70} tone={tone} compact showCountsDefault={true} />
      <div style={{ marginTop: 10, fontSize: 12, color: C.dim, fontStyle: "italic" }}>
        Once you can say AND tap this in time, continue to the next exercise below.
      </div>
    </div>
  );
}

// =====================================================================
// JOURNEY UI — serial step-by-step path. The learner can't skip; each
// step unlocks the next. Notes are discovered through the path itself.
// =====================================================================
function JourneyView({ stats, recordDojo, tone }) {
  const [stepIdx, setStepIdx] = React.useState(() => {
    // resume on the first not-yet-completed step
    const idx = JOURNEY.findIndex((s) => !courseDone(stats || {}, s.song.title));
    return idx === -1 ? 0 : idx;
  });
  const [practice, setPractice] = React.useState("listen"); // listen | score
  const listener = useListener();

  const step = JOURNEY[stepIdx];
  const allLearned = JOURNEY.slice(0, stepIdx + 1).flatMap((s) => s.newNotes);
  const completed = courseDone(stats || {}, step.song.title);

  return (
    <div>
      {/* path strip */}
      <div style={{ display: "flex", gap: 4, overflowX: "auto", padding: "6px 0 14px",
        marginBottom: 8, borderBottom: `1px solid ${C.line}` }}>
        {JOURNEY.map((s, i) => {
          const done = courseDone(stats || {}, s.song.title);
          const active = i === stepIdx;
          return (
            <button key={s.id} onClick={() => setStepIdx(i)}
              style={{ flexShrink: 0, width: 30, height: 30, borderRadius: 15,
                border: active ? `2px solid ${C.brassHi}` : `1px solid ${C.line}`,
                background: done ? s.color : (active ? C.panel2 : "transparent"),
                color: done ? C.bg : (active ? C.brassHi : C.dim),
                cursor: "pointer", fontWeight: 600, fontSize: 12, fontFamily: FONT_BODY }}>
              {i + 1}
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 6 }}>
        <h2 style={{ ...S.labH, fontSize: 26, marginBottom: 0 }}>{step.title}</h2>
        <span style={{ ...S.kindTag, color: step.color, borderColor: step.color }}>{step.tier}</span>
        {completed && <span style={{ color: step.color }}>✓ completed</span>}
      </div>
      <p style={{ color: C.dim, lineHeight: 1.65, marginBottom: 18, fontSize: 15 }}>{step.story}</p>

      {/* new notes for this step */}
      {step.newNotes.length > 0 && (
        <>
          <h3 style={S.sbSectionH}>① Discover {step.newNotes.length === 1 ? "this new note" : "these new notes"}</h3>
          <div style={S.sbNoteGrid}>
            {step.newNotes.map((nn, i) => {
              const midi = sbMidi(nn.s, nn.f);
              return (
                <div key={i} style={S.sbNoteCard}>
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span style={{ fontFamily: FONT_DISPLAY, fontSize: 26, color: C.brassHi }}>
                      {nn.name}
                    </span>
                    <button onClick={() => tone(midi, 0.7)} style={S.sbHear}>♪ hear</button>
                  </div>
                  <div style={{ color: C.ink, fontSize: 14, margin: "4px 0" }}>{nn.label}</div>
                  <div style={{ color: C.dim, fontSize: 12.5, lineHeight: 1.5 }}>
                    Finger: <b style={{ color: C.brassHi }}>{nn.finger}</b>
                  </div>
                  <div style={{ marginTop: 8 }}>
                    <MiniFretboard lo={Math.max(0, nn.f - 1)} hi={Math.min(24, nn.f + 2)}
                      answer={[{ string: nn.s, fret: nn.f }]} reveal />
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* drills */}
      <h3 style={S.sbSectionH}>② {step.newNotes.length ? "Drill" : "Warm up"}</h3>
      <p style={{ color: C.dim, fontSize: 13.5, marginBottom: 14 }}>
        Loop each one slowly. Listen mode lets the app play it for you; Score mode listens to YOU.
        Only one player runs at a time — starting one will stop another.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 24 }}>
        {(() => {
          // Build the rendered list: insert a CountTutorial before any drill that
          // introduces a count pattern not seen so far in this step.
          const elements = [];
          const seen = new Set(["quarter"]); // quarters are assumed known
          step.drills.forEach((dr, i) => {
            const pats = patternsInPhrase(dr.phrase);
            const newPats = [...pats].filter((p) => !seen.has(p));
            newPats.forEach((np) => {
              elements.push(
                <CountTutorial key={`ct-${i}-${np}`} pattern={np} tone={tone} />
              );
              seen.add(np);
            });
            elements.push(
              <div key={`d-${i}`}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
                  <span style={{ color: C.brassHi, fontWeight: 600 }}>Drill {i + 1}: {dr.t}</span>
                  <span style={{ color: C.dim, fontSize: 13 }}>{dr.goal}</span>
                </div>
                <TransportPlayer phrase={dr.phrase} ts={[4, 4]} keyIdx={0}
                  bpm={Math.round(step.song.bpm * 0.7)} tone={tone} compact />
              </div>
            );
          });
          // also check the song for any unseen patterns and tutorialize before it
          const songPats = patternsInPhrase(step.song.phrase);
          const newSongPats = [...songPats].filter((p) => !seen.has(p));
          newSongPats.forEach((np) => {
            elements.push(<CountTutorial key={`cts-${np}`} pattern={np} tone={tone} />);
            seen.add(np);
          });
          return elements;
        })()}
      </div>

      {/* the song */}
      <h3 style={S.sbSectionH}>③ Play the piece: {step.song.title}</h3>
      <p style={{ color: C.dim, fontSize: 13.5, marginBottom: 6 }}>
        {step.song.note} <span style={{ color: C.dim }}>· {step.song.origin}</span>
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: "10px 0 12px" }}>
        <button onClick={() => setPractice("listen")}
          style={{
            border: `2px solid ${practice === "listen" ? C.brass : C.line}`,
            background: practice === "listen" ? C.panel2 : "transparent",
            color: C.ink, padding: "14px 16px", borderRadius: 12, cursor: "pointer",
            textAlign: "left", fontFamily: FONT_BODY,
          }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: practice === "listen" ? C.brassHi : C.ink }}>
            👂 Listen & Learn
          </div>
          <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>
            The app plays it for you with count, fingering, and a playhead
          </div>
        </button>
        <button onClick={() => setPractice("score")}
          style={{
            border: `2px solid ${practice === "score" ? C.green : C.line}`,
            background: practice === "score" ? "rgba(127,166,80,0.08)" : "transparent",
            color: C.ink, padding: "14px 16px", borderRadius: 12, cursor: "pointer",
            textAlign: "left", fontFamily: FONT_BODY,
          }}>
          <div style={{ fontSize: 16, fontWeight: 600, color: practice === "score" ? C.green : C.ink }}>
            🎸 Score Me — Connect Guitar
          </div>
          <div style={{ fontSize: 12, color: C.dim, marginTop: 2 }}>
            Plug into your PC; the app listens and grades pitch + timing
          </div>
        </button>
      </div>

      {practice === "listen" ? (
        <TransportPlayer phrase={step.song.phrase} ts={[4, 4]} keyIdx={0}
          bpm={step.song.bpm} tone={tone} tip={step.song.tip} />
      ) : (
        <ScoredPlayback phrase={step.song.phrase} bpm={step.song.bpm}
          listener={listener} tone={tone}
          onDone={(r) => recordDojo(step.song.title, "scored", Math.round((r.points / (r.total*100))*100), r.points, 3)} />
      )}

      {/* nav */}
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26 }}>
        <button className="cta-ghost" style={S.ctaGhost} disabled={stepIdx === 0}
          onClick={() => setStepIdx(stepIdx - 1)}>← Previous step</button>
        <div style={{ display: "flex", gap: 10 }}>
          {!completed && (
            <button className="cta" style={S.cta}
              onClick={() => recordDojo(step.song.title, "journey", 100, 1, 3)}>
              ✓ Mark step complete
            </button>
          )}
          <button className="cta" style={{ ...S.cta, background: step.color }}
            disabled={stepIdx === JOURNEY.length - 1}
            onClick={() => setStepIdx(stepIdx + 1)}>Next step →</button>
        </div>
      </div>
    </div>
  );
}


// =====================================================================
// =====================================================================
// DISCOVERY LAB — the Exercise Lab as a sequential journey.
// For each exercise: (1) note names introduced, (2) notation symbols,
// (3) fret-board location, (4) counting method, then the player.
// User advances through the catalog one exercise at a time.
// =====================================================================
function DiscoveryLab({ tone }) {
  const isMobile = useIsMobile();
  const [idx, setIdx] = React.useState(() => {
    try { return parseInt(localStorage.getItem("ff_discovery_idx") || "0", 10); }
    catch (e) { return 0; }
  });

  // Generate the exercise at this index using the gradual sequence
  const ex = React.useMemo(() => discoveryExerciseAt(idx), [idx]);
  const stage = ex.stage;
  const stageNames = ["Quarters", "+ Eighths", "Eighth runs", "+ Sixteenths", "Dense"];

  // Save progress
  React.useEffect(() => {
    try { localStorage.setItem("ff_discovery_idx", String(idx)); } catch (e) {}
  }, [idx]);

  // Unique notes in the exercise (for the introduction panel)
  const uniqueNotes = React.useMemo(() => {
    const seen = new Set();
    const out = [];
    ex.phrase.forEach((e) => {
      if (e.rest) return;
      const key = `${e.s}:${e.f}`;
      if (!seen.has(key)) {
        seen.add(key);
        out.push({ s: e.s, f: e.f, midi: sbMidi(e.s, e.f) });
      }
    });
    return out.sort((a, b) => a.midi - b.midi);
  }, [ex]);

  // Detect which count pattern this exercise uses
  const patterns = React.useMemo(() => patternsInPhrase(ex.phrase), [ex]);
  const countingDesc = patterns.has("sixteenth")
    ? { name: "Sixteenth notes", chant: "1 e & a   2 e & a   3 e & a   4 e & a",
        words: ["1","e","&","a","2","e","&","a","3","e","&","a","4","e","&","a"],
        subBeats: 4,
        explain: "Four syllables per beat. Each beat is split into four equal parts." }
    : patterns.has("triplet")
    ? { name: "Triplets", chant: "1 trip let   2 trip let   3 trip let   4 trip let",
        words: ["1","trip","let","2","trip","let","3","trip","let","4","trip","let"],
        subBeats: 3,
        explain: "Three syllables per beat. The beat is split into three equal parts." }
    : patterns.has("eighth")
    ? { name: "Eighth notes", chant: "1 & 2 & 3 & 4 &",
        words: ["1","&","2","&","3","&","4","&"],
        subBeats: 2,
        explain: "Two syllables per beat. The '&' falls exactly halfway between numbers." }
    : { name: "Quarter notes", chant: "1   2   3   4",
        words: ["1","2","3","4"],
        subBeats: 1,
        explain: "One syllable per beat. The foundation of all counting." };

  // Note value summary for the notation panel
  const valueCounts = React.useMemo(() => {
    const counts = { whole: 0, half: 0, quarter: 0, eighth: 0, sixteenth: 0, triplet: 0, rest: 0 };
    ex.phrase.forEach((e) => {
      if (e.rest) { counts.rest++; return; }
      const b = e.b;
      if (Math.abs(b - 4) < 0.01) counts.whole++;
      else if (Math.abs(b - 2) < 0.01) counts.half++;
      else if (Math.abs(b - 1) < 0.01) counts.quarter++;
      else if (Math.abs(b - 0.5) < 0.01) counts.eighth++;
      else if (Math.abs(b - 0.25) < 0.01) counts.sixteenth++;
      else if (Math.abs(b - 1/3) < 0.01) counts.triplet++;
    });
    return counts;
  }, [ex]);

  const next = () => setIdx((i) => Math.min(i + 1, DISCOVERY_TOTAL - 1));
  const prev = () => setIdx((i) => Math.max(0, i - 1));
  const jump = (n) => setIdx(Math.max(0, Math.min(DISCOVERY_TOTAL - 1, n)));

  return (
    <div className="fade-in">
      {/* Progress header */}
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14,
        padding: isMobile ? "12px 14px" : "14px 18px", marginBottom: 18,
        display: "flex", alignItems: isMobile ? "stretch" : "center",
        flexDirection: isMobile ? "column" : "row",
        gap: isMobile ? 10 : 16, flexWrap: "wrap" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ color: C.dim, fontSize: isMobile ? 10 : 12,
            letterSpacing: isMobile ? 1.5 : 2, textTransform: "uppercase" }}>
            {isMobile
              ? `Stage ${stage} (${stageNames[stage - 1]}) · ${ex.unlockedCount}/${ex.totalNotes} notes`
              : `Discovery Lab · Stage ${stage} (${stageNames[stage - 1]}) · ${ex.unlockedCount}/${ex.totalNotes} notes unlocked`}
          </div>
          <div style={{ fontFamily: FONT_DISPLAY, fontSize: isMobile ? 18 : 22,
            color: C.brassHi, fontWeight: 600 }}>
            Exercise {idx + 1} of {DISCOVERY_TOTAL.toLocaleString()}
          </div>
          <div style={{ height: 6, background: C.line, borderRadius: 3, overflow: "hidden",
            marginTop: 6, maxWidth: isMobile ? "100%" : 400 }}>
            <div style={{ height: "100%", width: `${((idx + 1) / DISCOVERY_TOTAL) * 100}%`,
              background: C.brass, borderRadius: 3, transition: "width .4s" }} />
          </div>
        </div>
        <div style={{ display: "flex", gap: 8,
          justifyContent: isMobile ? "space-between" : "flex-end",
          width: isMobile ? "100%" : "auto" }}>
          <button onClick={() => jump(idx - 10)}
            style={{ ...S.ctaGhost, padding: isMobile ? "10px 14px" : "6px 12px",
              fontSize: isMobile ? 14 : 13, flex: isMobile ? 1 : "none" }}>« −10</button>
          <button onClick={prev} disabled={idx === 0}
            style={{ ...S.ctaGhost, padding: isMobile ? "10px 14px" : "6px 12px",
              fontSize: isMobile ? 14 : 13, opacity: idx === 0 ? 0.4 : 1,
              flex: isMobile ? 1 : "none" }}>
            ← Prev
          </button>
          <button onClick={() => jump(idx + 10)}
            style={{ ...S.ctaGhost, padding: isMobile ? "10px 14px" : "6px 12px",
              fontSize: isMobile ? 14 : 13, flex: isMobile ? 1 : "none" }}>+10 »</button>
        </div>
      </div>

      {/* New-note unlock banner */}
      {ex.isNewNoteIntro && (
        <div style={{
          background: "rgba(232,184,90,0.10)", border: `2px solid ${C.brassHi}`,
          borderRadius: 14,
          padding: isMobile ? "12px 14px" : "16px 20px",
          marginBottom: 14,
          display: "flex",
          alignItems: isMobile ? "stretch" : "center",
          flexDirection: isMobile ? "column" : "row",
          gap: isMobile ? 10 : 14,
        }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ fontSize: 28 }}>🎉</div>
            <div style={{ color: C.brassHi, fontSize: isMobile ? 11 : 13,
              letterSpacing: 1.5, fontWeight: 700, textTransform: "uppercase" }}>
              New note unlocked
            </div>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: C.ink, fontSize: isMobile ? 15 : 17,
              fontWeight: 600, marginTop: 2 }}>
              {ex.newNote.intro}
            </div>
            <div style={{ color: C.dim, fontSize: 13, marginTop: 4, lineHeight: 1.5 }}>
              This exercise focuses on your new note mixed with notes you already know.
              {!isMobile && " The next few exercises will reinforce it before another note is introduced."}
            </div>
          </div>
          <button onClick={() => tone(sbMidi(ex.newNote.s, ex.newNote.f), 0.7)}
            style={{ ...S.cta, padding: "10px 16px", fontSize: 13,
              alignSelf: isMobile ? "stretch" : "center" }}>
            ♪ Hear it
          </button>
        </div>
      )}

      {/* Step 1: NOTE NAMES + NOTATION SYMBOLS */}
      <div className="dl-step-card" style={dlStepCard}>
        <div style={dlStepHeader}>
          <span style={dlStepNum}>1</span>
          <span>Notes you'll play (and how they look on the staff)</span>
        </div>
        <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6, marginBottom: 12 }}>
          This exercise uses <b style={{ color: C.brassHi }}>{uniqueNotes.length}</b> distinct
          notes. Tap any to hear it. Each card shows the letter name AND how that note appears on the staff.
        </p>
        <div style={{
          display: "grid",
          gridTemplateColumns: isMobile
            ? "repeat(auto-fill, minmax(72px, 1fr))"
            : "repeat(auto-fill, minmax(94px, 1fr))",
          gap: isMobile ? 8 : 10,
        }}>
          {uniqueNotes.map((nn, i) => (
            <button key={i} onClick={() => tone(nn.midi, 0.7)}
              style={{ background: C.panel2, border: `1px solid ${C.line}`,
                borderRadius: 10, padding: isMobile ? "6px" : "10px",
                cursor: "pointer", fontFamily: FONT_BODY,
                display: "flex", flexDirection: "column", alignItems: "center" }}>
              <NoteOnStaff midi={nn.midi} />
              <span style={{ fontFamily: FONT_DISPLAY,
                fontSize: isMobile ? 18 : 22, fontWeight: 600,
                color: C.brassHi, marginTop: 4 }}>
                {sbName(nn.midi).replace(/\d+$/, "")}
              </span>
              <span style={{ fontSize: 10, color: C.dim, letterSpacing: 1 }}>
                {sbName(nn.midi)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Step 2: NOTATION SYMBOLS */}
      <div className="dl-step-card" style={dlStepCard}>
        <div style={dlStepHeader}>
          <span style={dlStepNum}>2</span>
          <span>Notation symbols in this exercise</span>
        </div>
        <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6, marginBottom: 12 }}>
          Watch for these note values on the staff.
        </p>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {[["whole", "𝅝", "Whole (4 beats)", valueCounts.whole],
            ["half", "𝅗𝅥", "Half (2 beats)", valueCounts.half],
            ["quarter", "♩", "Quarter (1 beat)", valueCounts.quarter],
            ["eighth", "♪", "Eighth (½ beat)", valueCounts.eighth],
            ["sixteenth", "𝅘𝅥𝅯", "Sixteenth (¼ beat)", valueCounts.sixteenth],
            ["triplet", "♪₃", "Triplet (⅓ beat)", valueCounts.triplet],
            ["rest", "𝄽", "Rest (silence)", valueCounts.rest],
          ].filter(([k, sym, lbl, n]) => n > 0).map(([k, sym, lbl, n]) => (
            <div key={k} style={{ background: C.panel2, border: `1px solid ${C.line}`,
              borderRadius: 10, padding: "10px 14px", display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 32, color: C.brassHi, fontFamily: "serif", minWidth: 24, textAlign: "center" }}>
                {sym}
              </span>
              <div>
                <div style={{ color: C.ink, fontSize: 13.5, fontWeight: 600 }}>{lbl}</div>
                <div style={{ color: C.dim, fontSize: 11.5 }}>{n} occurrence{n !== 1 ? "s" : ""}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Step 3: LOCATION ON FRETBOARD + Treble staff */}
      <div className="dl-step-card" style={dlStepCard}>
        <div style={dlStepHeader}>
          <span style={dlStepNum}>3</span>
          <span>Where on the fretboard — staff + neck side by side</span>
        </div>
        <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6, marginBottom: 12 }}>
          {ex.pos.name} — your hand covers frets <b style={{ color: C.brassHi }}>{ex.pos.lo}–{ex.pos.hi}</b>.
          The staff above shows how every note in this exercise looks; the larger neck below shows where to play them.
        </p>
        {/* Staff line with all unique notes */}
        <div style={{ background: "#f6efe0", borderRadius: 10, padding: "8px 10px", marginBottom: 14 }}>
          <NoteStrip midis={uniqueNotes.map((n) => n.midi)} />
        </div>
        {/* Larger fretboard */}
        {isMobile && (
          <div style={{ color: C.dim, fontSize: 11.5, fontStyle: "italic",
            marginBottom: 6, textAlign: "center" }}>
            ← swipe to scroll the fretboard →
          </div>
        )}
        <BigFretboard lo={ex.pos.lo} hi={ex.pos.hi}
          notes={uniqueNotes.map((nn) => ({ string: nn.s, fret: nn.f, midi: nn.midi }))}
          isMobile={isMobile} />
      </div>

      {/* Step 4: HOW TO COUNT with audible play button */}
      <div className="dl-step-card" style={dlStepCard}>
        <div style={dlStepHeader}>
          <span style={dlStepNum}>4</span>
          <span>How to count this rhythm</span>
        </div>
        <CountChantPlayer countingDesc={countingDesc} tone={tone} />
        <p style={{ color: C.dim, fontSize: 12.5, fontStyle: "italic", marginTop: 10 }}>
          Tip: say the count out loud before playing. If you can't say it, you can't play it.
        </p>
      </div>

      {/* Step 5: PLAY IT */}
      <div className="dl-step-card" style={{ ...dlStepCard, borderColor: C.brass }}>
        <div style={dlStepHeader}>
          <span style={{ ...dlStepNum, background: C.brass }}>▶</span>
          <span>Play the exercise</span>
        </div>
        <p style={{ color: C.dim, fontSize: 13.5, marginBottom: 12 }}>
          The player starts with Show Counts and Metronome on so you can hear and see the rhythm.
        </p>
        <TransportPlayer phrase={ex.phrase} ts={[4, 4]} keyIdx={0}
          bpm={[70, 80, 90, 80, 76][stage - 1]} tone={tone}
          fingerPos={ex.pos.lo} showFingers showCountsDefault />
      </div>

      {/* Footer nav */}
      <div style={{
        display: "flex",
        justifyContent: "space-between",
        marginTop: 18, gap: 12,
        position: isMobile ? "sticky" : "static",
        bottom: isMobile ? 0 : "auto",
        background: isMobile ? C.bg : "transparent",
        padding: isMobile ? "10px 0" : 0,
        zIndex: isMobile ? 10 : "auto",
      }}>
        <button className="cta-ghost" style={{
          ...S.ctaGhost, flex: 1,
          padding: isMobile ? "14px 12px" : undefined,
          fontSize: isMobile ? 14 : undefined,
          opacity: idx === 0 ? 0.4 : 1,
        }} disabled={idx === 0}
          onClick={prev}>← Prev</button>
        <button className="cta" style={{
          ...S.cta, background: C.brass, flex: 1,
          padding: isMobile ? "14px 12px" : undefined,
          fontSize: isMobile ? 14 : undefined,
        }} onClick={next}>
          Next →
        </button>
      </div>
    </div>
  );
}

const dlStepCard = {
  background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14,
  padding: "18px 20px", marginBottom: 14,
};
const dlStepHeader = {
  display: "flex", alignItems: "center", gap: 10, marginBottom: 10,
  fontFamily: FONT_DISPLAY, fontSize: 20, color: C.ink, fontWeight: 600,
};
const dlStepNum = {
  width: 28, height: 28, borderRadius: 14, background: C.brassHi, color: C.bg,
  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700,
};

// --- NoteOnStaff: one notehead on a tiny treble staff (for note cards) ---
function NoteOnStaff({ midi }) {
  const W = 80;
  const baseStep = midiToStep(64);
  // Compute where the notehead lands so we can size the SVG to include it
  // (low notes need extra space below the staff for ledger lines + stem)
  const staffTop = 18;
  const gap = 8;
  const lineY = (i) => staffTop + i * gap;
  const cy = lineY(4) - (midiToStep(midi) - baseStep) * (gap / 2);
  // Ensure the SVG is tall enough to show the note + ledger lines + stem.
  const stemReach = 22; // stem goes upward
  const noteBottom = cy + 8; // notehead extent below
  const noteTop = cy - stemReach;
  const padTop = Math.max(2, -noteTop + 4);
  const padBottom = Math.max(2, noteBottom - (lineY(4) + 4));
  const H = Math.max(80, lineY(4) + padBottom + 6);
  const offsetY = padTop > 0 ? padTop : 0;
  const ledgers = [];
  if (cy > lineY(4)) for (let ly = lineY(4) + gap; ly <= cy + 1; ly += gap) ledgers.push(ly);
  if (cy < lineY(0)) for (let ly = lineY(0) - gap; ly >= cy - 1; ly -= gap) ledgers.push(ly);
  const pc = midi % 12;
  const needAcc = pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
  return (
    <svg viewBox={`0 ${-offsetY} ${W} ${H}`} width="80" height={Math.min(H, 110)}
      style={{ background: "#f6efe0", borderRadius: 6 }}>
      {[0,1,2,3,4].map((i) => (
        <line key={i} x1="6" y1={lineY(i)} x2={W - 6} y2={lineY(i)} stroke="#b9a888" strokeWidth="0.8" />
      ))}
      <text x="6" y={lineY(4) + 2} fontSize="36" fill="#7a5b22" fontFamily="serif">&#119070;</text>
      {ledgers.map((ly, k) => (
        <line key={k} x1={W/2 - 7} y1={ly} x2={W/2 + 7} y2={ly} stroke="#b9a888" strokeWidth="0.8" />
      ))}
      {needAcc && <text x={W/2 - 12} y={cy + 4} fontSize="14" fill="#241c12" fontFamily="serif">&#9839;</text>}
      <ellipse cx={W/2} cy={cy} rx="5" ry="3.8" fill="#241c12" transform={`rotate(-20 ${W/2} ${cy})`} />
      <line x1={W/2 + 4.5} y1={cy} x2={W/2 + 4.5} y2={cy - 22} stroke="#241c12" strokeWidth="1.2" />
    </svg>
  );
}

// --- NoteStrip: a horizontal staff showing many noteheads in sequence ---
function NoteStrip({ midis }) {
  const W = Math.max(360, 60 + midis.length * 48);
  const H = 110;
  const lineY = (i) => 28 + i * 11;
  const baseStep = midiToStep(64);
  const yFor = (m) => lineY(4) - (midiToStep(m) - baseStep) * 5.5;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      {[0,1,2,3,4].map((i) => (
        <line key={i} x1="10" y1={lineY(i)} x2={W - 10} y2={lineY(i)} stroke="#b9a888" strokeWidth="1" />
      ))}
      <text x="10" y={lineY(4) + 2} fontSize="46" fill="#7a5b22" fontFamily="serif">&#119070;</text>
      <text x="24" y={lineY(4) + 22} fontSize="11" fill="#7a5b22" fontStyle="italic" fontFamily="serif">8</text>
      {midis.map((m, i) => {
        const cx = 60 + i * 48;
        const cy = yFor(m);
        const ledgers = [];
        if (cy > lineY(4)) for (let ly = lineY(4) + 11; ly <= cy + 1; ly += 11) ledgers.push(ly);
        if (cy < lineY(0)) for (let ly = lineY(0) - 11; ly >= cy - 1; ly -= 11) ledgers.push(ly);
        const pc = m % 12;
        const needAcc = pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
        return (
          <g key={i}>
            {ledgers.map((ly, k) => (
              <line key={k} x1={cx - 9} y1={ly} x2={cx + 9} y2={ly} stroke="#b9a888" strokeWidth="0.8" />
            ))}
            {needAcc && <text x={cx - 16} y={cy + 4} fontSize="16" fill="#241c12" fontFamily="serif">&#9839;</text>}
            <ellipse cx={cx} cy={cy} rx="6" ry="4.5" fill="#241c12" transform={`rotate(-20 ${cx} ${cy})`} />
            <line x1={cx + 5} y1={cy} x2={cx + 5} y2={cy - 28} stroke="#241c12" strokeWidth="1.3" />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#7a5b22"
              fontFamily="'Outfit',sans-serif" fontWeight="600">{sbName(m)}</text>
          </g>
        );
      })}
    </svg>
  );
}

// --- BigFretboard: larger fretboard with note names rendered on each dot ---
function BigFretboard({ lo, hi, notes, isMobile = false }) {
  const frets = [];
  for (let f = Math.max(0, lo - 1); f <= Math.min(24, hi + 1); f++) frets.push(f);
  const noteMap = new Map();
  (notes || []).forEach((n) => noteMap.set(`${n.string}:${n.fret}`, n));
  // Mobile: smaller cells so users see more frets without scrolling
  const cellW = isMobile ? 38 : 58;
  const cellH = isMobile ? 32 : 42;
  const rowH = isMobile ? 36 : 46;
  const labelW = isMobile ? 26 : 36;
  const dotSize = isMobile ? 26 : 36;
  return (
    <div style={{ overflowX: "auto", background: "#171310", border: "1px solid #3a2f24",
      borderRadius: 12, padding: isMobile ? 8 : 14 }}>
      <div style={{ minWidth: frets.length * cellW + labelW + 8 }}>
        {[5, 4, 3, 2, 1, 0].map((str) => (
          <div key={str} style={{ display: "flex", alignItems: "center", height: rowH }}>
            <div style={{ width: labelW, textAlign: "center", color: C.brassHi,
              fontSize: isMobile ? 12 : 14, flexShrink: 0, fontWeight: 600 }}>
              {["E", "A", "D", "G", "B", "e"][str]}
            </div>
            {frets.map((f) => {
              const key = `${str}:${f}`;
              const note = noteMap.get(key);
              const inWin = f >= lo && f <= hi;
              return (
                <div key={f}
                  style={{ width: cellW, height: cellH, flexShrink: 0,
                    borderLeft: f === 0 ? "3px solid #e8b85a" : "1px solid #3a2f24",
                    borderTop: "1px solid #3a2f24", borderRight: "1px solid #3a2f24",
                    borderBottom: "1px solid #3a2f24",
                    background: inWin ? "linear-gradient(180deg,#2a2118,#1d160f)" : "#120d09",
                    opacity: inWin ? 1 : 0.4,
                    display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {note && (
                    <div style={{
                      width: dotSize, height: dotSize, borderRadius: dotSize / 2,
                      background: "#7fa650",
                      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.4)",
                    }}>
                      <span style={{ color: "#fff", fontWeight: 700,
                        fontSize: isMobile ? 11 : 14, lineHeight: 1 }}>
                        {sbName(note.midi).replace(/\d+$/, "")}
                      </span>
                      <span style={{ color: "#fff", opacity: 0.7,
                        fontSize: isMobile ? 8 : 9, lineHeight: 1.2 }}>
                        f{note.fret}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
        <div style={{ display: "flex", marginTop: 6 }}>
          <div style={{ width: labelW, flexShrink: 0 }} />
          {frets.map((f) => (
            <div key={f} style={{ width: cellW, textAlign: "center", color: "#a99878",
              fontSize: isMobile ? 10 : 12, flexShrink: 0, fontWeight: 600 }}>
              {[0, 3, 5, 7, 9, 12, 15, 17, 19, 21, 24].includes(f) ? f : ""}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// --- CountChantPlayer: shows the chant, plays metronome ticks while
//     highlighting each word in turn so the learner can hear the count. ---
function CountChantPlayer({ countingDesc, tone }) {
  const [playing, setPlaying] = React.useState(false);
  const [activeWordIdx, setActiveWordIdx] = React.useState(-1);
  const timeoutsRef = React.useRef([]);
  const BPM = 70;
  const beatMs = 60000 / BPM;
  const subDur = beatMs / countingDesc.subBeats;

  const stop = () => {
    timeoutsRef.current.forEach(clearTimeout);
    timeoutsRef.current = [];
    setPlaying(false);
    setActiveWordIdx(-1);
    unregisterActivePlayer(stop);
  };

  const play = () => {
    registerActivePlayer(stop);
    setPlaying(true);
    countingDesc.words.forEach((w, i) => {
      timeoutsRef.current.push(setTimeout(() => {
        setActiveWordIdx(i);
        // tick on main beats (numbers) with accent, sub-beats with quieter click
        const isMain = /^[1-9]$/.test(w);
        if (tone) tone(isMain ? 92 : 84, 0.05, 0, "electric");
      }, i * subDur));
    });
    timeoutsRef.current.push(setTimeout(() => {
      setActiveWordIdx(-1);
      setPlaying(false);
      unregisterActivePlayer(stop);
    }, countingDesc.words.length * subDur + 200));
  };

  React.useEffect(() => () => stop(), []); // eslint-disable-line

  return (
    <div style={{ background: C.panel2, border: `1px solid ${C.line}`, borderRadius: 10,
      padding: "16px 20px", marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, flexWrap: "wrap", gap: 10 }}>
        <div style={{ color: C.brassHi, fontSize: 15, fontWeight: 600 }}>
          {countingDesc.name}
        </div>
        <button onClick={playing ? stop : play}
          style={{ ...S.cta, padding: "8px 16px", fontSize: 13 }}>
          {playing ? "❚❚ Stop" : "▶ Play count"}
        </button>
      </div>
      {/* Highlighted word display */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10, alignItems: "baseline" }}>
        {countingDesc.words.map((w, i) => {
          const isMain = /^[1-9]$/.test(w);
          const isActive = i === activeWordIdx;
          // insert a small space after every 4 sub-beats for visual chunking
          const isBeatBoundary = i > 0 && i % countingDesc.subBeats === 0;
          return (
            <React.Fragment key={i}>
              {isBeatBoundary && <span style={{ width: 14 }} />}
              <span style={{
                fontFamily: "monospace",
                fontSize: isMain ? 22 : 16,
                fontWeight: isMain ? 700 : 500,
                color: isActive ? C.ember : (isMain ? C.ink : C.dim),
                background: isActive ? "rgba(212,88,43,0.15)" : "transparent",
                padding: "2px 6px", borderRadius: 4,
                transition: "all .05s",
                minWidth: isMain ? 18 : 14, textAlign: "center",
              }}>{w}</span>
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ color: C.dim, fontSize: 13.5, lineHeight: 1.6 }}>
        {countingDesc.explain}
      </div>
    </div>
  );
}



function Songbook({ stats, recordDojo }) {
  const [unit, setUnit] = React.useState(null);
  const [sub, setSub] = React.useState("journey"); // journey | discovery | lessons | sight
  const tone = useTone().play;
  const done = stats || {};

  if (unit) {
    return (
      <div className="fade-in">
        <button className="cta-ghost" style={{ ...S.ctaGhost, marginBottom: 18 }}
          onClick={() => setUnit(null)}>← All units</button>
        <UnitView unit={unit} tone={tone} recordDojo={recordDojo} />
      </div>
    );
  }

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>🧭 Music Journey</h1>
      <p style={S.pageSub}>
        One unified path. <b>Journey</b> walks you serially through songs with new notes.
        <b> Discovery</b> introduces each exercise note-by-note, frame-by-frame, before you
        play. <b>Reading Lessons</b> teach notation theory step by step. <b>Sight-Reading</b>
        delivers strict no-stop reading drills for mastery.
      </p>

      <div style={{ display: "flex", gap: 8, marginBottom: 22, flexWrap: "wrap" }}>
        {[
          ["journey", `🧭 Journey (${JOURNEY.length} steps)`],
          ["discovery", `🔬 Discovery Lab (${DISCOVERY_TOTAL.toLocaleString()})`],
          ["lessons", "📖 Reading Lessons"],
          ["sight", "🎯 Sight-Reading Lab"],
        ].map(([id, t]) => (
          <button key={id} onClick={() => setSub(id)}
            style={{ ...S.chip, padding: "10px 18px", fontSize: 14,
              background: sub === id ? C.brass : C.panel2, color: sub === id ? C.bg : C.ink }}>
            {t}
          </button>
        ))}
      </div>

      {sub === "journey" && <JourneyView stats={stats} recordDojo={recordDojo} tone={tone} />}
      {sub === "discovery" && <DiscoveryLab tone={tone} />}
      {sub === "lessons" && <ReadingLessonsInline stats={stats} recordDojo={recordDojo} tone={tone} />}
      {sub === "sight" && <SightReadingLab tone={tone} recordDojo={recordDojo} />}
    </div>
  );
}

// Inline version of Reading Course content for embedding in Music Journey
function ReadingLessonsInline({ stats, recordDojo, tone }) {
  const [lesson, setLesson] = React.useState(null);
  const done = stats || {};
  if (lesson) {
    return (
      <div className="fade-in">
        <button className="cta-ghost" style={{ ...S.ctaGhost, marginBottom: 18 }}
          onClick={() => setLesson(null)}>← Back to lessons</button>
        {lesson.kind === "tutorial"
          ? <Tutorial topic={lesson.topic} tone={tone} lesson={lesson}
              complete={() => recordDojo(lesson.id, "tutorial", 100, 1, 2)} />
          : <LessonWorkshop lesson={lesson} tone={tone} stats={done}
              recordDojo={recordDojo} />}
      </div>
    );
  }
  return (
    <div>
      <p style={{ color: C.dim, fontSize: 14, lineHeight: 1.6, marginBottom: 18, maxWidth: 700 }}>
        Notation theory and graded reading studies in the Leavitt method — staff, note values,
        rests, time signatures, then position-by-position reading and writing.
      </p>
      {COURSE.map((u) => (
        <div key={u.unit} style={{ marginBottom: 24 }}>
          <div style={S.tierHead}>
            <span style={{ ...S.tierDot, background: u.color }} />
            <span style={S.tierName}>{u.unit}</span>
            <span style={S.tierCount}>
              {u.lessons.filter((l) => courseDone(done, l.id)).length}/{u.lessons.length}
            </span>
          </div>
          <div style={S.moduleGrid}>
            {u.lessons.map((l) => {
              const d = courseDone(done, l.id);
              return (
                <div key={l.id} className="lift" onClick={() => setLesson(l)}
                  style={{ ...S.moduleCard, borderColor: d ? u.color : C.line }}>
                  <div style={S.modTop}>
                    <span style={{ ...S.kindTag, color: l.kind === "tutorial" ? C.brassHi : C.ember,
                      borderColor: l.kind === "tutorial" ? C.brassHi : C.ember }}>
                      {l.kind === "tutorial" ? "Tutorial" : "Read + Write"}
                    </span>
                    {d && <span style={{ color: u.color, fontSize: 18 }}>✓</span>}
                  </div>
                  <div style={S.modTitle}>{l.t}</div>
                  <div style={S.modMin}>
                    {l.kind === "tutorial" ? "Learn the concept"
                      : `Frets ${l.lo}–${l.hi} · Key of ${KEYS[l.key].name}`}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function UnitView({ unit, tone, recordDojo }) {
  return (
    <div>
      <h2 style={{ ...S.labH, fontSize: 28, marginBottom: 6 }}>{unit.title}</h2>
      <p style={{ color: C.dim, lineHeight: 1.6, marginBottom: 22 }}>{unit.intro}</p>

      {/* new notes */}
      <h3 style={S.sbSectionH}>① New notes in this unit</h3>
      <div style={S.sbNoteGrid}>
        {unit.notes.map((nk) => {
          const info = NOTE_INTROS[nk];
          const midi = sbMidi(info.s, info.f);
          return (
            <div key={nk} style={S.sbNoteCard}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontFamily: FONT_DISPLAY, fontSize: 26, color: C.brassHi }}>
                  {sbName(midi)}
                </span>
                <button onClick={() => tone(midi, 0.7)} style={S.sbHear}>♪ hear</button>
              </div>
              <div style={{ color: C.ink, fontSize: 14, margin: "4px 0" }}>{info.label}</div>
              <div style={{ color: C.dim, fontSize: 12.5, lineHeight: 1.5 }}>{info.tip}</div>
              <div style={{ marginTop: 8 }}>
                <MiniFretboard lo={Math.max(0, info.f - 1)} hi={info.f + 2}
                  answer={[{ string: info.s, fret: info.f }]} reveal />
              </div>
            </div>
          );
        })}
      </div>

      {/* exercises */}
      <h3 style={S.sbSectionH}>② Muscle-memory exercises</h3>
      <p style={{ color: C.dim, fontSize: 13.5, marginBottom: 14 }}>
        Loop each one slowly until your fingers move on their own. Raise the speed only when it's clean.
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 28 }}>
        {unit.exercises.map((ex, i) => (
          <div key={i}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
              <span style={{ color: C.brassHi, fontWeight: 600 }}>Exercise {i + 1}: {ex.t}</span>
              <span style={{ color: C.dim, fontSize: 13 }}>{ex.goal}</span>
            </div>
            <TransportPlayer phrase={ex.phrase} ts={unit.song.ts} keyIdx={unit.song.key}
              bpm={Math.round(unit.song.bpm * 0.7)} tone={tone} compact />
          </div>
        ))}
      </div>

      {/* the song */}
      <h3 style={S.sbSectionH}>③ Play the piece: {unit.song.title}</h3>
      <p style={{ color: C.dim, fontSize: 13.5, marginBottom: 6 }}>
        {unit.song.note} <span style={{ color: C.dim }}>· {unit.song.origin}</span>
      </p>
      <TransportPlayer phrase={unit.song.phrase} ts={unit.song.ts} keyIdx={unit.song.key}
        bpm={unit.song.bpm} tone={tone} />

      <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
        <button className="cta" style={S.cta}
          onClick={() => recordDojo(unit.song.title, "song", 100, 1, 5)}>
          Mark “{unit.song.title}” learned
        </button>
      </div>
    </div>
  );
}


// ---------- Songwriter ----------
function Songwriter() {
  const [key, setKey] = useState("C");
  const [mode, setMode] = useState("Major");
  const [prog, setProg] = useState([0, 4, 5, 3]);

  const romanMajor = ["I", "ii", "iii", "IV", "V", "vi", "vii°"];
  const romanMinor = ["i", "ii°", "III", "iv", "v", "VI", "VII"];
  const intervals = mode === "Major" ? SCALES["Major (Ionian)"] : SCALES["Natural Minor (Aeolian)"];
  const roman = mode === "Major" ? romanMajor : romanMinor;
  const qualities = mode === "Major"
    ? ["", "m", "m", "", "", "m", "dim"]
    : ["m", "dim", "", "m", "m", "", ""];

  const chordName = (deg) => {
    const r = NOTES.indexOf(key);
    return NOTES[(r + intervals[deg]) % 12] + qualities[deg];
  };

  const presets = {
    "Pop (I–V–vi–IV)": [0, 4, 5, 3],
    "Blues (I–IV–I–V)": [0, 3, 0, 4],
    "Doo-wop (I–vi–IV–V)": [0, 5, 3, 4],
    "Andalusian (i–VII–VI–V)": [0, 6, 5, 4],
    "Jazz ii–V–I": [1, 4, 0],
  };

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Songwriting Workshop</h1>
      <p style={S.pageSub}>
        Build diatonic progressions in any key using the number system. Swap
        degrees, try presets, and learn why each chord belongs.
      </p>

      <div style={S.controls}>
        <Select label="Key" value={key} options={NOTES} onChange={setKey} />
        <Select label="Mode" value={mode} options={["Major", "Minor"]} onChange={setMode} />
      </div>

      <h3 style={S.labH}>Presets</h3>
      <div style={S.chipRow}>
        {Object.entries(presets).map(([n, p]) => (
          <button key={n} onClick={() => setProg(p)} style={{ ...S.chip, background: C.panel2, color: C.ink }}>
            {n}
          </button>
        ))}
      </div>

      <h3 style={S.labH}>Your Progression</h3>
      <div style={S.progRow}>
        {prog.map((deg, i) => (
          <div key={i} style={S.progCard}>
            <div style={{ fontSize: 13, color: C.dim }}>{roman[deg]}</div>
            <div style={{ fontSize: 26, fontFamily: FONT_DISPLAY, color: C.brassHi }}>
              {chordName(deg)}
            </div>
            <select
              value={deg}
              onChange={(e) => {
                const next = [...prog];
                next[i] = +e.target.value;
                setProg(next);
              }}
              style={S.miniSelect}
            >
              {roman.map((r, d) => (
                <option key={d} value={d}>{r}</option>
              ))}
            </select>
            <button
              onClick={() => setProg(prog.filter((_, k) => k !== i))}
              style={S.delBtn}
            >×</button>
          </div>
        ))}
        <button onClick={() => setProg([...prog, 0])} style={S.addCard}>+ Add</button>
      </div>

      <div style={S.infoBox}>
        <strong style={{ color: C.brassHi }}>Tip:</strong> Tension wants to resolve.
        The V chord pulls strongly back to I; the ii–V–I is the engine of jazz.
        Try ending phrases on I for closure or on V to keep momentum.
      </div>
    </div>
  );
}

// ---------- Record Studio (PC mic / audio interface) ----------
function RecordStudio({ sessions, addSession }) {
  const [status, setStatus] = useState("idle"); // idle, armed, recording, done
  const [level, setLevel] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [url, setUrl] = useState(null);
  const [label, setLabel] = useState("");
  const [device, setDevice] = useState("");

  const mediaRef = useRef(null);
  const chunksRef = useRef([]);
  const rafRef = useRef(null);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const startRef = useRef(0);
  const timerRef = useRef(null);

  const arm = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const track = stream.getAudioTracks()[0];
      setDevice(track.label || "Default input");
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      ctxRef.current = ctx;
      analyserRef.current = analyser;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++)
          peak = Math.max(peak, Math.abs(data[i] - 128));
        setLevel(Math.min(100, (peak / 128) * 140));
        rafRef.current = requestAnimationFrame(loop);
      };
      loop();

      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setUrl(URL.createObjectURL(blob));
        chunksRef.current = [];
      };
      mediaRef.current = rec;
      setStatus("armed");
    } catch (e) {
      alert(
        "Microphone / audio interface access was blocked. Allow mic permission in your browser to record from your PC's input."
      );
    }
  };

  const start = () => {
    if (!mediaRef.current) return;
    chunksRef.current = [];
    setUrl(null);
    mediaRef.current.start();
    startRef.current = Date.now();
    setSeconds(0);
    timerRef.current = setInterval(
      () => setSeconds(Math.floor((Date.now() - startRef.current) / 1000)),
      250
    );
    setStatus("recording");
  };

  const stop = () => {
    if (mediaRef.current && mediaRef.current.state !== "inactive")
      mediaRef.current.stop();
    clearInterval(timerRef.current);
    setStatus("done");
  };

  const logSession = () => {
    addSession({
      label: label || "Practice Session",
      minutes: Math.max(1, Math.round(seconds / 60)),
      at: Date.now(),
    });
    setLabel("");
    setStatus("armed");
    setUrl(null);
    setSeconds(0);
  };

  useEffect(() => () => {
    cancelAnimationFrame(rafRef.current);
    clearInterval(timerRef.current);
    if (ctxRef.current) ctxRef.current.close();
  }, []);

  return (
    <div className="fade-in">
      <h1 className="page-h" style={S.pageH}>Record & Monitor</h1>
      <p style={S.pageSub}>
        Connect your guitar through your PC — a USB audio interface, an amp's line
        out, or just your computer's microphone. FretForge captures the take,
        shows a live input meter, and logs the session to your progress history.
      </p>

      <div style={S.recPanel}>
        <div style={S.recLeft}>
          <div style={S.meterLabel}>INPUT LEVEL {device && `· ${device}`}</div>
          <div style={S.meterTrack}>
            <div
              style={{
                ...S.meterFill,
                width: `${level}%`,
                background:
                  level > 85 ? C.ember : level > 50 ? C.brassHi : C.green,
              }}
            />
          </div>
          <div style={S.timer}>
            {String(Math.floor(seconds / 60)).padStart(2, "0")}:
            {String(seconds % 60).padStart(2, "0")}
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {status === "idle" && (
              <button className="cta" style={S.cta} onClick={arm}>
                🎙 Connect Input
              </button>
            )}
            {status === "armed" && (
              <button className="cta" style={{ ...S.cta, background: C.ember, color: "#fff" }} onClick={start}>
                ● Record
              </button>
            )}
            {status === "recording" && (
              <button className="cta" style={{ ...S.cta, background: C.ember, color: "#fff" }} onClick={stop}>
                ■ Stop
              </button>
            )}
          </div>
        </div>

        <div style={S.recRight}>
          {url ? (
            <>
              <div style={S.meterLabel}>PLAYBACK</div>
              <audio src={url} controls style={{ width: "100%", marginTop: 8 }} />
              <input
                placeholder="Name this session (e.g. Pentatonic warmup)"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                style={S.input}
              />
              <button className="cta" style={S.cta} onClick={logSession}>
                Save to Progress Log
              </button>
            </>
          ) : (
            <div style={S.recHint}>
              <p style={{ color: C.dim, lineHeight: 1.6 }}>
                <strong style={{ color: C.brassHi }}>Connecting from a PC:</strong>
                <br />
                1. Plug your interface or mic into your computer.
                <br />
                2. Click <em>Connect Input</em> and allow access.
                <br />
                3. Watch the meter respond as you play, then hit Record.
              </p>
            </div>
          )}
        </div>
      </div>

      <h2 style={S.sectionH}>Practice Log</h2>
      {sessions.length === 0 ? (
        <div style={S.empty}>Your recorded sessions will appear here.</div>
      ) : (
        <div style={S.sessList}>
          {sessions.map((s, i) => (
            <div key={i} style={S.sessRow}>
              <span style={{ color: C.brassHi }}>♪</span>
              <span style={{ flex: 1 }}>{s.label}</span>
              <span style={{ color: C.dim }}>{fmtMin(s.minutes)}</span>
              <span style={{ color: C.dim, fontSize: 12 }}>
                {new Date(s.at).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------- Shared small components ----------
function Select({ label, value, options, onChange }) {
  return (
    <label style={S.selWrap}>
      <span style={S.selLabel}>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} style={S.select}>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}

function Grain() {
  return <div style={S.grain} aria-hidden />;
}

// ---------- helpers ----------
function fmtMin(m) {
  if (!m) return "0m";
  const h = Math.floor(m / 60);
  const r = m % 60;
  return h ? `${h}h ${r}m` : `${r}m`;
}
function computeStreak(sessions) {
  if (!sessions.length) return 0;
  const days = new Set(
    sessions.map((s) => new Date(s.at).toDateString())
  );
  let streak = 0;
  let d = new Date();
  while (days.has(d.toDateString())) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// ---------- styles ----------
const S = {
  root: { minHeight: "100vh", background: C.bg, color: C.ink, fontFamily: FONT_BODY, position: "relative" },
  grain: {
    position: "fixed", inset: 0, pointerEvents: "none", opacity: 0.04, zIndex: 1,
    backgroundImage:
      "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
  },
  header: {
    position: "sticky", top: 0, zIndex: 10, display: "flex", alignItems: "center",
    gap: 24, padding: "14px 28px", background: "rgba(13,11,8,0.92)",
    backdropFilter: "blur(10px)", borderBottom: `1px solid ${C.line}`, flexWrap: "wrap",
  },
  brandWrap: { display: "flex", alignItems: "center", gap: 12 },
  brand: { fontFamily: FONT_DISPLAY, fontSize: 26, fontWeight: 600, color: C.brassHi, lineHeight: 1 },
  tagline: { fontSize: 11, letterSpacing: 2, color: C.dim, textTransform: "uppercase" },
  nav: { display: "flex", gap: 4, flexWrap: "wrap", flex: 1 },
  navBtn: {
    border: "none", padding: "8px 14px", borderRadius: 8, fontSize: 13.5,
    cursor: "pointer", fontFamily: FONT_BODY, transition: "all .2s",
  },
  headerStat: { fontSize: 14 },
  main: { maxWidth: 1080, margin: "0 auto", padding: "34px 28px 60px", position: "relative", zIndex: 2 },
  footer: { textAlign: "center", padding: "20px", color: C.dim, fontSize: 12, borderTop: `1px solid ${C.line}` },

  hero: { display: "flex", gap: 40, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", marginBottom: 40 },
  heroKicker: { color: C.ember, letterSpacing: 4, fontSize: 12, fontWeight: 600 },
  heroH1: { fontFamily: FONT_DISPLAY, fontSize: 46, lineHeight: 1.05, margin: "10px 0 14px", color: C.ink, maxWidth: 540, fontWeight: 600 },
  heroSub: { color: C.dim, fontSize: 16, lineHeight: 1.65, maxWidth: 520 },
  cta: { background: C.brass, color: C.bg, border: "none", padding: "12px 22px", borderRadius: 10, fontWeight: 600, fontSize: 14.5, cursor: "pointer", fontFamily: FONT_BODY },
  ctaGhost: { background: "transparent", color: C.ink, border: `1px solid ${C.dim}`, padding: "12px 22px", borderRadius: 10, fontWeight: 500, fontSize: 14.5, cursor: "pointer", fontFamily: FONT_BODY },
  ringText: { position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" },

  statRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 16, marginBottom: 40 },
  stat: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: "20px 22px" },
  statVal: { fontSize: 32, fontFamily: FONT_DISPLAY, fontWeight: 600 },
  statLabel: { color: C.dim, fontSize: 13, marginTop: 4 },

  sectionH: { fontFamily: FONT_DISPLAY, fontSize: 26, color: C.ink, margin: "10px 0 18px", fontWeight: 600 },
  kindGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 16, marginBottom: 40 },
  kindCard: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 20, position: "relative" },
  kindDot: { width: 10, height: 10, borderRadius: 5, position: "absolute", top: 20, right: 20 },
  kindName: { color: C.dim, fontSize: 13, letterSpacing: 1 },
  kindPct: { fontSize: 34, fontFamily: FONT_DISPLAY, color: C.ink, fontWeight: 600 },
  bar: { height: 6, background: C.line, borderRadius: 3, overflow: "hidden", margin: "8px 0" },
  barFill: { height: "100%", borderRadius: 3, transition: "width .8s ease" },
  kindSub: { color: C.dim, fontSize: 12 },

  empty: { background: C.panel, border: `1px dashed ${C.line}`, borderRadius: 14, padding: 30, textAlign: "center", color: C.dim },
  sessList: { display: "flex", flexDirection: "column", gap: 8 },
  sessRow: { display: "flex", alignItems: "center", gap: 14, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 10, padding: "12px 18px", fontSize: 14 },

  pageH: { fontFamily: FONT_DISPLAY, fontSize: 40, color: C.ink, fontWeight: 600, marginBottom: 8 },
  pageSub: { color: C.dim, fontSize: 15.5, lineHeight: 1.6, maxWidth: 640, marginBottom: 28 },

  tierHead: { display: "flex", alignItems: "center", gap: 12, marginBottom: 16 },
  tierDot: { width: 14, height: 14, borderRadius: 7 },
  tierName: { fontFamily: FONT_DISPLAY, fontSize: 24, color: C.ink, fontWeight: 600 },
  tierCount: { color: C.dim, fontSize: 14, marginLeft: "auto" },
  moduleGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 14 },
  moduleCard: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18, cursor: "pointer", transition: "all .2s" },
  modTop: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  kindTag: { fontSize: 10.5, letterSpacing: 1, border: "1px solid", borderRadius: 6, padding: "3px 8px", textTransform: "uppercase" },
  check: { width: 26, height: 26, borderRadius: 7, border: "1.5px solid", cursor: "pointer", fontSize: 14, lineHeight: 1, fontWeight: 700 },
  modTitle: { fontSize: 16.5, color: C.ink, fontWeight: 500, lineHeight: 1.3 },
  modMin: { color: C.dim, fontSize: 12.5, marginTop: 6 },
  modBody: { marginTop: 12, paddingTop: 12, borderTop: `1px solid ${C.line}`, color: C.dim, fontSize: 13.5, lineHeight: 1.55 },

  controls: { display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 24 },
  selWrap: { display: "flex", flexDirection: "column", gap: 6 },
  selLabel: { fontSize: 12, color: C.dim, letterSpacing: 1, textTransform: "uppercase" },
  select: { background: C.panel2, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 8, padding: "10px 14px", fontSize: 14, fontFamily: FONT_BODY, minWidth: 150 },
  toggle: { display: "flex", alignItems: "center", gap: 8, color: C.dim, fontSize: 14, cursor: "pointer" },

  fbWrap: { overflowX: "auto", background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 18 },
  fbRow: { display: "flex", alignItems: "center", height: 40 },
  fbOpen: { width: 36, textAlign: "center", color: C.brassHi, fontWeight: 600, flexShrink: 0 },
  fbCell: { width: 46, height: 40, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, position: "relative", background: "linear-gradient(180deg, #2a2118, #1d160f)" },
  fbDot: { width: 30, height: 30, borderRadius: 15, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700, fontFamily: FONT_BODY },
  fbNums: { display: "flex", marginTop: 6 },
  fbNum: { width: 46, textAlign: "center", color: C.dim, fontSize: 12, flexShrink: 0 },
  infoBox: { marginTop: 22, background: C.panel2, border: `1px solid ${C.line}`, borderRadius: 12, padding: "16px 20px", fontSize: 15, lineHeight: 1.6, color: C.ink },

  twoCol: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 20 },
  labPanel: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 16, padding: 24 },
  labH: { fontFamily: FONT_DISPLAY, fontSize: 22, color: C.brassHi, marginBottom: 16, fontWeight: 600 },
  chipRow: { display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 },
  chip: { border: `1px solid ${C.line}`, borderRadius: 20, padding: "7px 15px", fontSize: 13.5, cursor: "pointer", fontFamily: FONT_BODY },
  builderOut: { marginTop: 8 },
  noteChip: { display: "flex", flexDirection: "column", alignItems: "center", background: C.panel2, borderRadius: 10, padding: "10px 14px", minWidth: 48, border: `1px solid ${C.line}` },
  builderNote: { color: C.dim, fontSize: 13, marginTop: 16, lineHeight: 1.5 },

  staffWrap: { background: "#f6efe0", borderRadius: 14, padding: "20px 16px", overflowX: "auto" },

  progRow: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "stretch", marginBottom: 8 },
  progCard: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 12, padding: "14px 16px", minWidth: 110, textAlign: "center", position: "relative" },
  miniSelect: { marginTop: 8, background: C.panel2, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 6, padding: "4px 6px", fontSize: 12, width: "100%" },
  delBtn: { position: "absolute", top: 6, right: 8, background: "none", border: "none", color: C.ember, cursor: "pointer", fontSize: 16 },
  addCard: { background: "transparent", border: `1.5px dashed ${C.dim}`, borderRadius: 12, color: C.dim, cursor: "pointer", minWidth: 90, fontSize: 14, fontFamily: FONT_BODY },

  recPanel: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(280px,1fr))", gap: 20, background: C.panel, border: `1px solid ${C.line}`, borderRadius: 18, padding: 28, marginBottom: 36 },
  recLeft: {},
  recRight: {},
  meterLabel: { fontSize: 11, letterSpacing: 2, color: C.dim, textTransform: "uppercase", marginBottom: 8 },
  meterTrack: { height: 18, background: C.panel2, borderRadius: 9, overflow: "hidden", border: `1px solid ${C.line}` },
  meterFill: { height: "100%", transition: "width .05s linear", borderRadius: 9 },
  timer: { fontFamily: FONT_DISPLAY, fontSize: 48, color: C.ink, margin: "16px 0", fontWeight: 600 },
  recHint: { background: C.panel2, borderRadius: 12, padding: 20, fontSize: 14, border: `1px solid ${C.line}` },
  input: { width: "100%", background: C.panel2, color: C.ink, border: `1px solid ${C.line}`, borderRadius: 8, padding: "10px 14px", fontSize: 14, margin: "14px 0", fontFamily: FONT_BODY, boxSizing: "border-box" },

  // Reading Dojo
  dojoModeRow: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", gap: 12, marginBottom: 22 },
  dojoModeBtn: { border: "1.5px solid", borderRadius: 12, padding: "14px 16px", cursor: "pointer", textAlign: "left", fontFamily: FONT_BODY, transition: "all .2s" },
  dojoPanel: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 18, padding: 24, marginTop: 6 },
  staffCard: { background: "#f6efe0", borderRadius: 12, padding: "8px 10px", marginBottom: 14 },
  dojoPrompt: { color: C.ink, fontSize: 15.5, lineHeight: 1.55, margin: "4px 0 14px" },
  dojoFoot: { display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16, fontSize: 14 },
  replayBtn: { marginLeft: 10, background: C.panel2, color: C.brassHi, border: `1px solid ${C.line}`, borderRadius: 8, padding: "4px 12px", cursor: "pointer", fontSize: 13, fontFamily: FONT_BODY },
  runIntro: { textAlign: "center", padding: "10px 0" },
  runResult: { textAlign: "center", padding: "10px 0" },
  runStatsRow: { display: "flex", justifyContent: "center", gap: 40, marginTop: 18, fontSize: 24, fontFamily: FONT_DISPLAY },
  runStatLbl: { fontSize: 11, color: C.dim, letterSpacing: 1, fontFamily: FONT_BODY },
  runHud: { display: "flex", justifyContent: "space-between", fontSize: 14, color: C.dim, marginBottom: 12, fontVariantNumeric: "tabular-nums" },
  bestGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(140px,1fr))", gap: 12 },
  bestCard: { background: C.panel2, border: `1px solid ${C.line}`, borderRadius: 12, padding: 16, textAlign: "center" },

  // Songbook
  sbSectionH: { fontFamily: FONT_DISPLAY, fontSize: 21, color: C.ink, fontWeight: 600, margin: "8px 0 10px" },
  sbNoteGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 14, marginBottom: 28 },
  sbNoteCard: { background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: 16 },
  sbHear: { background: C.panel2, color: C.brassHi, border: `1px solid ${C.line}`, borderRadius: 8, padding: "3px 10px", cursor: "pointer", fontSize: 12, fontFamily: FONT_BODY },

  tutP: { color: C.ink, fontSize: 15.5, lineHeight: 1.65, margin: "0 0 14px" },
  tutCallout: { background: C.panel2, border: `1px solid ${C.line}`, borderLeft: `3px solid ${C.brass}`, borderRadius: 8, padding: "14px 18px", color: C.ink, fontSize: 14, lineHeight: 1.6, marginTop: 18 },
  valueRow: { display: "flex", alignItems: "center", gap: 16, padding: "12px 0", borderBottom: `1px solid ${C.line}` },
};

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Outfit:wght@400;500;600&display=swap');
* { box-sizing: border-box; }
body { margin: 0; -webkit-text-size-adjust: 100%; overscroll-behavior-y: contain; }
select option { background: #211b15; }
.fade-in { animation: fade .5s ease; }
@keyframes fade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.lift { transition: transform .2s ease, border-color .2s ease; }
.lift:hover { transform: translateY(-3px); border-color: ${C.brass}; }
.cta:hover { filter: brightness(1.1); }
.cta-ghost:hover { border-color: ${C.brassHi}; color: ${C.brassHi}; }
.nav-btn:hover { color: ${C.brassHi} !important; }
.fret-dot:hover { transform: scale(1.15); }
::-webkit-scrollbar { height: 10px; width: 10px; }
::-webkit-scrollbar-thumb { background: ${C.line}; border-radius: 5px; }

/* Mobile-friendly tweaks */
@media (max-width: 720px) {
  body { -webkit-tap-highlight-color: transparent; }
  /* bigger native checkboxes on mobile */
  input[type="checkbox"] { transform: scale(1.2); accent-color: #e8b85a; }
  /* prevent iOS zooming on input focus */
  input[type="text"], input[type="number"], select { font-size: 16px !important; }
  /* tighter main content padding */
  main { padding: 16px 12px 80px !important; }
  /* smooth scrolling */
  html { scroll-behavior: smooth; }
  /* shrink the big hero on mobile */
  .hero-h1 { font-size: 30px !important; line-height: 1.1 !important; margin: 6px 0 10px !important; max-width: 100% !important; }
  .hero-sub { font-size: 15px !important; line-height: 1.55 !important; max-width: 100% !important; }
  .hero-kicker { font-size: 10px !important; letterSpacing: 2px !important; }
  /* the hero row stacks naturally with flex-wrap; gap shrinks */
  .hero-row { gap: 16px !important; margin-bottom: 22px !important; }
  /* page headings smaller */
  .page-h { font-size: 28px !important; line-height: 1.1 !important; }
  /* tighter stat row */
  .stat-row { gap: 10px !important; }
  /* CTA buttons full-width on mobile when stacked */
  .cta, .cta-ghost { padding: 14px 18px !important; font-size: 15px !important; }
  /* Discovery Lab nav buttons more comfortable */
  .lift { transition: none; }
  .lift:hover { transform: none; }
  /* Discovery Lab step cards: tighter padding on mobile */
  .dl-step-card { padding: 14px 12px !important; }
}
/* Larger touch hit-areas for clickable notes on the staff */
@media (pointer: coarse) {
  svg g[data-active] { cursor: pointer; }
  svg g[data-active] ellipse { stroke-width: 2 !important; }
}
`;

export default App;
