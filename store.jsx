// ---- API-backed store ----
// Loads everything on mount, keeps a local copy, syncs writes to the server.
// In GUEST mode (user === null) we fall back to localStorage and skip network.

function uid(prefix = "id") { return prefix + "-" + Math.random().toString(36).slice(2, 9); }

const GUEST_KEY = "studydesk.guest.v1";
const GUEST_SEED = () => ({ subjects: [], progress: {} });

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

// toast notification bus
const ToastBus = (() => {
  const listeners = new Set();
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    show(msg, type = "info") {
      const id = Date.now() + Math.random();
      listeners.forEach(fn => fn({ msg, type, id }));
    },
  };
})();
window.showToast = (msg, type = "info") => ToastBus.show(msg, type);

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
  // Always reflects the latest committed state so queueSubject can read it at fire time.
  const dataRef = React.useRef(data);
  dataRef.current = data;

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
  // Reads from dataRef at fire time so the PUT always carries the latest state,
  // even when multiple rapid updates coalesce in the debounce window.
  const queueSubject = (id) => {
    if (isGuest) return;
    queueRef.current.schedule("subject:" + id, () => {
      const subject = dataRef.current.subjects.find(s => s.id === id);
      if (subject) return StudyApi.upsertSubject(subject.id, subject);
    });
  };
  const queueProgress = (subjectId, prog) => {
    if (isGuest) return;
    queueRef.current.schedule("prog:" + subjectId, () => StudyApi.putProgress(subjectId, prog));
  };

  function updateSubjectLocal(id, transform) {
    setData(d => ({
      ...d,
      subjects: d.subjects.map(s => s.id !== id ? s : transform(s)),
    }));
    queueSubject(id);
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
    addSubject(name, tagline, color, extra = {}) {
      const s = {
        id: uid("sub"), name, tagline: tagline || "", color: color || "#c66a3d",
        sections: [], flashcards: [], practice: [],
        ...extra,
      };
      setData(d => ({ ...d, subjects: [...d.subjects, s] }));
      queueSubject(s.id);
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
      if (fc.section) card.section = fc.section.trim();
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

    // ---- Drawings ----
    addDrawing(subjectId, drawing) {
      updateSubjectLocal(subjectId, s => ({ ...s, drawings: [...(s.drawings || []), drawing] }));
    },
    deleteDrawing(subjectId, drawingId) {
      updateSubjectLocal(subjectId, s => ({ ...s, drawings: (s.drawings || []).filter(d => d.id !== drawingId) }));
    },
    clearDrawings(subjectId, sectionId) {
      updateSubjectLocal(subjectId, s => ({
        ...s,
        drawings: sectionId
          ? (s.drawings || []).filter(d => d.sectionId !== sectionId)
          : [],
      }));
    },
    updateDrawing(subjectId, drawingId, patch) {
      updateSubjectLocal(subjectId, s => ({
        ...s,
        drawings: (s.drawings || []).map(d => d.id === drawingId ? { ...d, ...patch } : d),
      }));
    },
    replaceDrawings(subjectId, sectionId, newDrawings) {
      updateSubjectLocal(subjectId, s => ({
        ...s,
        drawings: [...(s.drawings || []).filter(d => d.sectionId !== sectionId), ...newDrawings],
      }));
    },

    // ---- Sticky notes ----
    addStickyNote(subjectId, note) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, stickyNotes: [...(s.stickyNotes || []), note] }));
    },
    updateStickyNote(subjectId, noteId, patch) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, stickyNotes: (s.stickyNotes || []).map(n => n.id === noteId ? { ...n, ...patch } : n) }));
    },
    deleteStickyNote(subjectId, noteId) {
      updateSubjectLocal(subjectId, (s) => ({ ...s, stickyNotes: (s.stickyNotes || []).filter(n => n.id !== noteId) }));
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

Object.assign(window, { useApiStore, useSyncState, SyncBus, ToastBus, uid });
