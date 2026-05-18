// ---- API-backed store ----
// Loads everything on mount, keeps a local copy, syncs writes to the server.
// In GUEST mode (user === null) we fall back to localStorage and skip network.

function uid(prefix = "id") { return prefix + "-" + Math.random().toString(36).slice(2, 9); }

const GUEST_KEY = "studydesk.guest.v1";
const GUEST_SEED = () => ({
  subjects: [{
    id: "sub-demo",
    name: "Chemistry (sample)",
    tagline: "Try out the app — sign in to save",
    color: "#c66a3d",
    sections: [{
      id: uid("sec"),
      title: "The Atom",
      body: "An atom is the smallest unit of matter that retains the chemical properties of an element. It consists of a dense central nucleus containing protons and neutrons, surrounded by a cloud of electrons.\n\nProtons carry a positive charge, electrons carry a negative charge, and neutrons are uncharged.",
    }],
    flashcards: [
      { id: uid("fc"), front: "What particle determines an element's identity?", back: "The proton — the atomic number equals the number of protons." },
      { id: uid("fc"), front: "Avogadro's number?", back: "6.022 × 10²³ entities per mole." },
    ],
    practice: [{
      id: uid("q"),
      type: "mc",
      question: "Which subatomic particle has no charge?",
      choices: ["Proton", "Electron", "Neutron", "Positron"],
      answer: 2,
      explanation: "Neutrons are electrically neutral.",
    }],
  }],
  progress: {},
});

function loadGuest() {
  try {
    const raw = localStorage.getItem(GUEST_KEY);
    if (!raw) return GUEST_SEED();
    const d = JSON.parse(raw);
    if (!d.progress) d.progress = {};
    if (!Array.isArray(d.subjects)) d.subjects = [];
    return d;
  } catch { return GUEST_SEED(); }
}
function saveGuest(d) { try { localStorage.setItem(GUEST_KEY, JSON.stringify(d)); } catch {} }

// shared sync-state observer
const SyncBus = (() => {
  const listeners = new Set();
  let state = { status: "idle", at: 0, err: null }; // idle | saving | saved | error
  return {
    subscribe(fn) { listeners.add(fn); fn(state); return () => listeners.delete(fn); },
    set(s) { state = { ...state, ...s }; listeners.forEach(fn => fn(state)); },
  };
})();

function useSyncState() {
  const [s, setS] = React.useState({ status: "idle", at: 0, err: null });
  React.useEffect(() => SyncBus.subscribe(setS), []);
  return s;
}

// debounce per-key queue: we coalesce multiple writes to the same resource into one PUT
function createSyncQueue() {
  const pending = new Map(); // key -> { fn, timer }
  let inflight = 0;

  function schedule(key, fn, delay = 400) {
    if (pending.has(key)) clearTimeout(pending.get(key).timer);
    const entry = { fn, timer: null };
    pending.set(key, entry);
    entry.timer = setTimeout(() => run(key), delay);
  }

  async function run(key) {
    const entry = pending.get(key);
    if (!entry) return;
    pending.delete(key);
    inflight++;
    SyncBus.set({ status: "saving" });
    try {
      await entry.fn();
      if (inflight === 1 && pending.size === 0) {
        SyncBus.set({ status: "saved", at: Date.now(), err: null });
      }
    } catch (e) {
      console.error("Sync failed for", key, e);
      SyncBus.set({ status: "error", err: e.message || "Save failed" });
    } finally {
      inflight--;
    }
  }

  return { schedule };
}

function useApiStore(user) {
  const isGuest = !user;
  const [data, setData] = React.useState({ subjects: [], progress: {} });
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState(null);
  const queueRef = React.useRef(createSyncQueue());

  // initial load
  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true); setError(null);
      if (isGuest) {
        const d = loadGuest();
        if (!cancelled) { setData(d); setLoading(false); }
        return;
      }
      try {
        const [subjects, progress] = await Promise.all([
          StudyApi.listSubjects(),
          StudyApi.getProgress(),
        ]);
        if (!cancelled) {
          setData({ subjects: subjects || [], progress: progress || {} });
          setLoading(false);
        }
      } catch (e) {
        if (!cancelled) { setError(e.message); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, isGuest]);

  // persist guest changes to localStorage
  React.useEffect(() => {
    if (isGuest && !loading) saveGuest(data);
  }, [data, isGuest, loading]);

  // helpers --------------------------------------
  const queueSubject = (subject) => {
    if (isGuest) return;
    queueRef.current.schedule("subject:" + subject.id, () => StudyApi.upsertSubject(subject.id, subject));
  };
  const queueProgress = (subjectId, prog) => {
    if (isGuest) return;
    queueRef.current.schedule("prog:" + subjectId, () => StudyApi.putProgress(subjectId, prog));
  };

  function updateSubjectLocal(id, transform) {
    let updated;
    setData(d => {
      const subjects = d.subjects.map(s => {
        if (s.id !== id) return s;
        updated = transform(s);
        return updated;
      });
      return { ...d, subjects };
    });
    if (updated) queueSubject(updated);
  }

  function updateProgressLocal(subjectId, transform) {
    let updated;
    setData(d => {
      const cur = d.progress[subjectId] || { readSections: [], learnedCards: [], practiceAttempts: [] };
      updated = transform(cur);
      return { ...d, progress: { ...d.progress, [subjectId]: updated } };
    });
    if (updated) queueProgress(subjectId, updated);
  }

  const api = React.useMemo(() => ({
    data,
    loading,
    error,
    user,

    // ---- Subjects ----
    addSubject(name, tagline, color) {
      const s = {
        id: uid("sub"), name, tagline: tagline || "", color: color || "#c66a3d",
        sections: [], flashcards: [], practice: [],
      };
      setData(d => ({ ...d, subjects: [...d.subjects, s] }));
      queueSubject(s);
      return s.id;
    },
    updateSubject(id, patch) {
      updateSubjectLocal(id, (s) => ({ ...s, ...patch }));
    },
    async deleteSubject(id) {
      setData(d => ({
        ...d,
        subjects: d.subjects.filter(s => s.id !== id),
        progress: Object.fromEntries(Object.entries(d.progress).filter(([k]) => k !== id)),
      }));
      if (isGuest) return;
      try { await StudyApi.deleteSubject(id); } catch (e) { SyncBus.set({ status: "error", err: e.message }); }
    },

    addSection(subjectId, section) {
      const sec = { id: uid("sec"), title: section.title || "Untitled", body: section.body || "", ...(section.blocks ? { blocks: section.blocks } : {}) };
      updateSubjectLocal(subjectId, (s) => ({ ...s, sections: [...s.sections, sec] }));
      return sec.id;
    },
    updateSection(subjectId, sectionId, patch) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, sections: s.sections.map(sec => sec.id === sectionId ? { ...sec, ...patch } : sec) }));
    },
    deleteSection(subjectId, sectionId) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, sections: s.sections.filter(sec => sec.id !== sectionId) }));
    },

    addFlashcard(subjectId, fc) {
      const card = { id: uid("fc"), front: fc.front || "", back: fc.back || "" };
      updateSubjectLocal(subjectId, (s) => ({ ...s, flashcards: [...s.flashcards, card] }));
    },
    updateFlashcard(subjectId, cardId, patch) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, flashcards: s.flashcards.map(c => c.id === cardId ? { ...c, ...patch } : c) }));
    },
    deleteFlashcard(subjectId, cardId) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, flashcards: s.flashcards.filter(c => c.id !== cardId) }));
    },

    addQuestion(subjectId, q) {
      const question = { id: uid("q"), question: q.question || "", choices: q.choices || ["", "", "", ""], answer: q.answer ?? 0, explanation: q.explanation || "", type: q.type, difficulty: q.difficulty };
      updateSubjectLocal(subjectId, (s) => ({ ...s, practice: [...s.practice, question] }));
    },
    updateQuestion(subjectId, qid, patch) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, practice: s.practice.map(q => q.id === qid ? { ...q, ...patch } : q) }));
    },
    deleteQuestion(subjectId, qid) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, practice: s.practice.filter(q => q.id !== qid) }));
    },

    // ---- Progress ----
    getProgress(subjectId) {
      return data.progress[subjectId] || { readSections: [], learnedCards: [], practiceAttempts: [] };
    },
    toggleSectionRead(subjectId, sectionId) {
      updateProgressLocal(subjectId, (p) => ({
        ...p,
        readSections: p.readSections.includes(sectionId)
          ? p.readSections.filter(i => i !== sectionId)
          : [...p.readSections, sectionId],
      }));
    },
    toggleCardLearned(subjectId, cardId) {
      updateProgressLocal(subjectId, (p) => ({
        ...p,
        learnedCards: p.learnedCards.includes(cardId)
          ? p.learnedCards.filter(i => i !== cardId)
          : [...p.learnedCards, cardId],
      }));
    },
    recordPracticeAttempt(subjectId, attempt) {
      updateProgressLocal(subjectId, (p) => ({
        ...p,
        practiceAttempts: [{ date: Date.now(), ...attempt }, ...p.practiceAttempts].slice(0, 20),
      }));
    },
    resetSubjectProgress(subjectId) {
      setData(d => {
        const next = { ...d.progress }; delete next[subjectId];
        return { ...d, progress: next };
      });
      // wipe on server by writing an empty progress doc (or could DELETE — but PUT empty is fine)
      queueProgress(subjectId, { readSections: [], learnedCards: [], practiceAttempts: [] });
    },
  }), [data, loading, error, user]);

  return api;
}

Object.assign(window, { useApiStore, useSyncState, SyncBus, uid });
