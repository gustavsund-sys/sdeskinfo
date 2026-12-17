import { useEffect, useState, type FormEvent } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import {
  addDoc,
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  BookmarkPlus,
  Clock3,
  LogOut,
  Monitor,
  Plus,
  Settings as SettingsIcon,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { auth, db } from "../firebase";
import { useDisplayData } from "../hooks/useFirestoreData";
import { getOpeningStatus } from "../lib/openingHours";
import {
  activeAt,
  localInput,
  swedishTime,
  toDate,
  upcomingAt,
} from "../lib/time";
import {
  DEFAULT_SETTINGS,
  type DisplaySettings,
  type MessageType,
  type OpeningHours,
  type Priority,
  type ServiceMessage,
  type WeekdayKey,
} from "../types";
import { DisplayCanvas } from "../components/DisplayCanvas";
import { DISPLAY_FONT_OPTIONS, displayFontStack } from "../lib/fonts";

function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const adminEmail = import.meta.env.VITE_ADMIN_EMAIL?.trim();
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!adminEmail) {
      setError("Inloggningen behöver konfigureras. Se README.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await signInWithEmailAndPassword(auth, adminEmail, password);
    } catch {
      setError("Lösenordet är fel.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand">
          <span className="brand-mark">ÖU</span>
          <span>Service desk</span>
        </div>
        <p className="kicker">Lösenordsskyddad administration</p>
        <h1>Logga in</h1>
        <form onSubmit={submit}>
          <label>
            Lösenord
            <input
              type="password"
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button className="button primary" disabled={busy || !adminEmail}>
            {busy ? "Loggar in…" : "Logga in"}
          </button>
        </form>
      </section>
    </main>
  );
}

function Shell() {
  return (
    <div className="admin-shell">
      <aside className="admin-nav">
        <div className="brand">
          <span className="brand-mark">ÖU</span>
          <span>Service desk</span>
        </div>
        <nav aria-label="Administration">
          <NavLink end to="/admin">
            <Monitor />
            Översikt
          </NavLink>
          <NavLink to="/admin/new">
            <Plus />
            Ny information
          </NavLink>
          <NavLink to="/admin/settings">
            <SettingsIcon />
            Presentation
          </NavLink>
          <NavLink to="/admin/opening-hours">
            <Clock3 />
            Öppettider
          </NavLink>
        </nav>
        <button className="nav-signout" onClick={() => signOut(auth)}>
          <LogOut />
          Logga ut
        </button>
      </aside>
      <div className="admin-main">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="new" element={<MessageEditor />} />
          <Route path="edit/:id" element={<MessageEditor />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="opening-hours" element={<OpeningHoursPage />} />
        </Routes>
      </div>
    </div>
  );
}
export function AdminApp() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  if (user === undefined)
    return <div className="admin-loading">Service desk</div>;
  return user ? <Shell /> : <Login />;
}

function useHeartbeatStatus() {
  const [lastSeen, setLastSeen] = useState<Date | null>(null);
  useEffect(
    () =>
      onSnapshot(doc(db, "displayStatus", "main"), (s) =>
        setLastSeen(toDate(s.data()?.lastSeen)),
      ),
    [],
  );
  return {
    lastSeen,
    online: !!lastSeen && Date.now() - lastSeen.getTime() < 120000,
  };
}
function Dashboard() {
  const { messages, settings } = useDisplayData();
  const { lastSeen, online } = useHeartbeatStatus();
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  const openingStatus = getOpeningStatus(settings.openingHours, now);
  const active = messages.filter((m) => activeAt(m, now));
  const upcoming = messages
    .filter((m) => upcomingAt(m, now))
    .sort(
      (a, b) => toDate(a.startAt)!.getTime() - toDate(b.startAt)!.getTime(),
    );
  return (
    <>
      <header className="page-header">
        <div>
          <p className="kicker">Informationsskärm</p>
          <h1>Översikt</h1>
        </div>
        <Link className="button primary" to="/admin/new">
          <Plus />
          Ny information
        </Link>
      </header>
      <section className="status-card">
        <div className={`status-icon ${online ? "online" : "offline"}`}>
          <Monitor />
        </div>
        <div>
          <p className="card-label">Skärmens status</p>
          <h2>{online ? "Online" : "Offline"}</h2>
          <p>Senast kontakt: {swedishTime(lastSeen)}</p>
        </div>
        <span className={`status-pill ${online ? "online" : "offline"}`}>
          {online ? "Kontakt" : "Ingen kontakt"}
        </span>
      </section>
      <section className="status-card">
        <div className={`status-icon ${openingStatus.isOpen ? "online" : "offline"}`}>
          <Clock3 aria-hidden="true" />
        </div>
        <div>
          <p className="card-label">Service desk</p>
          <h2>{openingStatus.status}</h2>
          <p>{openingStatus.detail}</p>
        </div>
        <Link className="button secondary" to="/admin/opening-hours">
          Öppettider
        </Link>
      </section>
      <MessageSection
        title="Just nu"
        empty="Ingen information visas just nu."
        messages={active}
      />
      <MessageSection
        title="Kommande"
        empty="Ingen information är schemalagd."
        messages={upcoming}
      />
    </>
  );
}
const messageDateTime = new Intl.DateTimeFormat("sv-SE", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Stockholm",
});

function messageInterval(message: ServiceMessage) {
  const start = toDate(message.startAt);
  const end = toDate(message.endAt);
  if (!start) return "Starttid saknas";
  return end
    ? `${messageDateTime.format(start)} – ${messageDateTime.format(end)}`
    : `Från ${messageDateTime.format(start)} (tills vidare)`;
}

function MessageSection({
  title,
  empty,
  messages,
}: {
  title: string;
  empty: string;
  messages: ServiceMessage[];
}) {
  return (
    <section className="admin-section">
      <div className="section-title">
        <h2>{title}</h2>
        <span>{messages.length}</span>
      </div>
      {!messages.length ? (
        <div className="empty-state">{empty}</div>
      ) : (
        <div className="message-list">
          {messages.map((m) => (
            <article
              className={`message-card priority-${m.priority}`}
              key={m.id}
            >
              <div>
                <div className="message-meta">
                  <span>{m.type}</span>
                  <span>{m.priority}</span>
                  <span>
                    <Clock3 aria-hidden="true" /> {messageInterval(m)}
                  </span>
                </div>
                <h3>{m.title}</h3>
                <p>{m.body}</p>
              </div>
              <div className="card-actions">
                <Link className="button secondary" to={`/admin/edit/${m.id}`}>
                  Redigera
                </Link>
                {activeAt(m) && (
                  <button
                    className="button secondary"
                    onClick={() =>
                      updateDoc(doc(db, "messages", m.id), {
                        endAt: Timestamp.now(),
                        updatedAt: serverTimestamp(),
                      })
                    }
                  >
                    <XCircle />
                    Avsluta
                  </button>
                )}
                <button
                  className="icon-button danger"
                  aria-label={`Ta bort ${m.title}`}
                  onClick={() =>
                    confirm(`Ta bort ”${m.title}”?`) &&
                    deleteDoc(doc(db, "messages", m.id))
                  }
                >
                  <Trash2 />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

type Draft = {
  title: string;
  body: string;
  type: MessageType;
  priority: Priority;
  start: string;
  end: string;
};
type InfoTemplate = {
  id: string;
  title: string;
  body: string;
  type: MessageType;
  priority: Priority;
};
const freshDraft = (): Draft => {
  const start = new Date();
  const end = new Date(start.getTime() + 3600000);
  return {
    title: "",
    body: "",
    type: "information",
    priority: "normal",
    start: localInput(start),
    end: localInput(end),
  };
};
function MessageEditor() {
  const nav = useNavigate();
  const path = useLocation().pathname;
  const id = path.split("/").pop()!;
  const editing = id !== "new";
  const [draft, setDraft] = useState(freshDraft);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<InfoTemplate[]>([]);
  const [templateStatus, setTemplateStatus] = useState("");
  const { settings } = useDisplayData();
  useEffect(() => {
    if (editing) return;
    return onSnapshot(collection(db, "messageTemplates"), (snap) =>
      setTemplates(
        snap.docs.map(
          (item) => ({ id: item.id, ...item.data() }) as InfoTemplate,
        ),
      ),
    );
  }, [editing]);
  useEffect(() => {
    if (!editing) return;
    getDoc(doc(db, "messages", id)).then((s) => {
      if (s.exists()) {
        const m = s.data() as ServiceMessage;
        setDraft({
          title: m.title,
          body: m.body,
          type: m.type,
          priority: m.priority,
          start: localInput(toDate(m.startAt)!),
          end: toDate(m.endAt) ? localInput(toDate(m.endAt)!) : "",
        });
      }
    });
  }, [editing, id]);
  const previewMessage: ServiceMessage = {
    id: "preview",
    title: draft.title || "Rubrik",
    body: draft.body || "Skriv ett meddelande för att se förhandsvisningen.",
    type: draft.type,
    priority: draft.priority,
    startAt: new Date(0),
    endAt: null,
    enabled: true,
  };
  async function saveTemplate() {
    if (!draft.title.trim() || !draft.body.trim()) {
      setTemplateStatus("Fyll i rubrik och meddelande först.");
      return;
    }
    await addDoc(collection(db, "messageTemplates"), {
      title: draft.title.trim(),
      body: draft.body.trim(),
      type: draft.type,
      priority: draft.priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    setTemplateStatus("Informationsmallen är sparad.");
  }
  async function save(
    mode: "schedule" | "now",
    quick?: "30" | "60" | "day" | "forever" | "custom",
  ) {
    if (!draft.title.trim() || !draft.body.trim()) return;
    setSaving(true);
    let start = new Date(draft.start);
    let end = draft.end ? new Date(draft.end) : null;
    if (mode === "now") {
      start = new Date();
      if (quick === "30") end = new Date(Date.now() + 1800000);
      if (quick === "60") end = new Date(Date.now() + 3600000);
      if (quick === "day") {
        end = new Date();
        end.setHours(23, 59, 59, 999);
      }
      if (quick === "forever") end = null;
    }
    const payload = {
      title: draft.title.trim(),
      body: draft.body.trim(),
      type: draft.type,
      priority: draft.priority,
      startAt: Timestamp.fromDate(start),
      endAt: end ? Timestamp.fromDate(end) : null,
      enabled: true,
      updatedAt: serverTimestamp(),
    };
    if (editing) await updateDoc(doc(db, "messages", id), payload);
    else
      await addDoc(collection(db, "messages"), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    setSaving(false);
    nav("/admin");
  }
  return (
    <>
      <header className="page-header">
        <div>
          <p className="kicker">Information</p>
          <h1>{editing ? "Redigera information" : "Ny information"}</h1>
        </div>
      </header>
      <div className="editor-grid">
        <form
          className="editor-card"
          onSubmit={(e) => {
            e.preventDefault();
            save("schedule");
          }}
        >
          {!editing && templates.length > 0 && (
            <label className="template-picker">
              Utgå från informationsmall
              <select
                defaultValue=""
                onChange={(e) => {
                  const template = templates.find(
                    (item) => item.id === e.target.value,
                  );
                  if (template)
                    setDraft({
                      ...draft,
                      title: template.title,
                      body: template.body,
                      type: template.type,
                      priority: template.priority,
                    });
                }}
              >
                <option value="">Välj mall…</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Rubrik
            <input
              required
              maxLength={90}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Meddelande
            <textarea
              required
              rows={5}
              maxLength={500}
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
          </label>
          <div className="two-col">
            <label>
              Kategori
              <select
                value={draft.type}
                onChange={(e) =>
                  setDraft({ ...draft, type: e.target.value as MessageType })
                }
              >
                <option value="information">Information</option>
                <option value="warning">Varning</option>
                <option value="closed">Stängt</option>
                <option value="maintenance">Underhåll</option>
              </select>
            </label>
            <label>
              Prioritet
              <select
                value={draft.priority}
                onChange={(e) =>
                  setDraft({ ...draft, priority: e.target.value as Priority })
                }
              >
                <option value="normal">Normal</option>
                <option value="important">Viktig</option>
                <option value="urgent">Brådskande</option>
              </select>
            </label>
            <label>
              Start
              <input
                type="datetime-local"
                required
                value={draft.start}
                onChange={(e) => setDraft({ ...draft, start: e.target.value })}
              />
            </label>
            <label>
              Slut
              <input
                type="datetime-local"
                value={draft.end}
                onChange={(e) => setDraft({ ...draft, end: e.target.value })}
              />
            </label>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="button secondary"
              onClick={() => setPreview((v) => !v)}
            >
              Förhandsvisa
            </button>
            {!editing && (
              <button
                type="button"
                className="button secondary"
                onClick={saveTemplate}
              >
                <BookmarkPlus />
                Spara som informationsmall
              </button>
            )}
            <button className="button secondary" disabled={saving}>
              Schemalägg
            </button>
          </div>
          {templateStatus && (
            <p className="save-note" role="status">
              {templateStatus}
            </p>
          )}
          <fieldset className="quick-publish">
            <legend>Publicera nu</legend>
            <button type="button" onClick={() => save("now", "30")}>
              30 minuter
            </button>
            <button type="button" onClick={() => save("now", "60")}>
              1 timme
            </button>
            <button type="button" onClick={() => save("now", "day")}>
              Resten av dagen
            </button>
            <button type="button" onClick={() => save("now", "forever")}>
              Tills vidare
            </button>
            {draft.end && (
              <button type="button" onClick={() => save("now", "custom")}>
                Egen sluttid
              </button>
            )}
          </fieldset>
        </form>
        <aside className={`preview-card ${preview ? "preview-open" : ""}`}>
          <div className="preview-label">
            <span>Förhandsvisning</span>
            <span>16:9</span>
          </div>
          <div className="preview-frame">
            <DisplayCanvas
              settings={settings}
              messages={[previewMessage]}
              preview
            />
          </div>
        </aside>
      </div>
    </>
  );
}

const PPTX_MAX_SIZE = 25 * 1024 * 1024;
const VIDEO_MAX_SIZE = 100 * 1024 * 1024;
const PRESENTATION_CHUNK_SIZE = 700_000;
const PRESENTATION_BATCH_SIZE = 3;
async function removePresentation(id: string) {
  const chunks = await getDocs(collection(db, "presentations", id, "chunks"));
  const batch = writeBatch(db);
  chunks.forEach((item) => batch.delete(item.ref));
  batch.delete(doc(db, "presentations", id));
  await batch.commit();
}
const weekdayLabels: Record<WeekdayKey, string> = {
  monday: "Måndag",
  tuesday: "Tisdag",
  wednesday: "Onsdag",
  thursday: "Torsdag",
  friday: "Fredag",
  saturday: "Lördag",
  sunday: "Söndag",
};
const weekdays = Object.keys(weekdayLabels) as WeekdayKey[];
function OpeningHoursEditor({
  value,
  onChange,
}: {
  value: OpeningHours;
  onChange: (next: OpeningHours) => void;
}) {
  function update(day: WeekdayKey, changes: Partial<OpeningHours[WeekdayKey]>) {
    onChange({ ...value, [day]: { ...value[day], ...changes } });
  }
  return (
    <section className="opening-hours-editor">
      <div>
        <h2>Öppettider</h2>
        <p>
          Disken är stängd som standard. Aktivera de dagar och tider då den är
          öppen. Lunch är valfri.
        </p>
      </div>
      <div className="hours-table">
        <div className="hours-heading" aria-hidden="true">
          <span>Dag</span>
          <span>Status</span>
          <span>Från</span>
          <span>Till</span>
          <span>Lunch från</span>
          <span>Lunch till</span>
        </div>
        {weekdays.map((day) => {
          const item = value[day];
          return (
            <div
              className={`hours-day-row ${item.enabled ? "enabled" : ""}`}
              key={day}
            >
              <strong>{weekdayLabels[day]}</strong>
              <button
                type="button"
                className={`hours-status-button ${item.enabled ? "is-open" : "is-closed"}`}
                role="switch"
                aria-checked={item.enabled}
                aria-label={`${weekdayLabels[day]}: ${item.enabled ? "Öppet, klicka för att stänga" : "Stängt, klicka för att öppna"}`}
                onClick={() => update(day, { enabled: !item.enabled })}
              >
                <span className="hours-switch-track" aria-hidden="true">
                  <span className="hours-switch-thumb" />
                </span>
                <span className="hours-switch-label">
                  {item.enabled ? "Öppet" : "Stängt"}
                </span>
              </button>
              <label>
                <span>Från</span>
                <input
                  type="time"
                  value={item.open}
                  disabled={!item.enabled}
                  required={item.enabled}
                  onChange={(e) => update(day, { open: e.target.value })}
                />
              </label>
              <label>
                <span>Till</span>
                <input
                  type="time"
                  value={item.close}
                  disabled={!item.enabled}
                  required={item.enabled}
                  onChange={(e) => update(day, { close: e.target.value })}
                />
              </label>
              <label>
                <span>Lunch från</span>
                <input
                  type="time"
                  value={item.lunchStart}
                  disabled={!item.enabled}
                  onChange={(e) => update(day, { lunchStart: e.target.value })}
                />
              </label>
              <label>
                <span>Lunch till</span>
                <input
                  type="time"
                  value={item.lunchEnd}
                  disabled={!item.enabled}
                  onChange={(e) => update(day, { lunchEnd: e.target.value })}
                />
              </label>
            </div>
          );
        })}
      </div>
    </section>
  );
}
function OpeningHoursPage() {
  const { settings, messages } = useDisplayData();
  const [draft, setDraft] = useState<OpeningHours | null>(null);
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const openingHours = draft ?? settings.openingHours;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    try {
      await setDoc(doc(db, "settings", "display"), { openingHours }, { merge: true });
      setStatus("Öppettiderna är sparade.");
    } catch {
      setStatus("Det gick inte att spara öppettiderna. Försök igen.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <header className="page-header">
        <div>
          <p className="kicker">Informationsskärm</p>
          <h1>Öppettider</h1>
        </div>
      </header>
      <div className="settings-grid">
        <form className="editor-card" onSubmit={submit}>
          <fieldset disabled={saving} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <OpeningHoursEditor value={openingHours} onChange={(next) => {
              setDraft(next);
              setStatus("");
            }} />
          </fieldset>
          <button className="button primary" disabled={!draft || saving}>
            {saving ? "Sparar…" : "Spara öppettider"}
          </button>
          {status && <span className="save-note" role="status">{status}</span>}
        </form>
        <aside className="preview-card preview-open">
          <div className="preview-label">
            <span>Förhandsvisning</span>
            <span>16:9</span>
          </div>
          <div className="preview-frame">
            <DisplayCanvas settings={{ ...settings, openingHours }} messages={messages} preview />
          </div>
        </aside>
      </div>
    </>
  );
}

const VIDEO_JOB_STORAGE_KEY = "sdeskinfo.activeVideoJobId";
const VIDEO_TRIGGER_URL = import.meta.env.VITE_VIDEO_TRIGGER_URL?.trim();

function SettingsPage() {
  const { settings, messages } = useDisplayData();
  const [form, setForm] = useState<DisplaySettings>(DEFAULT_SETTINGS);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState("");
  const [uploadJobId, setUploadJobId] = useState(() => {
    try {
      return window.localStorage.getItem(VIDEO_JOB_STORAGE_KEY) ?? "";
    } catch {
      return "";
    }
  });
  const [uploadProgress, setUploadProgress] = useState(0);
  useEffect(() => setForm(settings), [settings]);
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    return onSnapshot(
      query(collection(db, "videoJobs"), where("requestedBy", "==", uid)),
      (snapshot) => {
        const latest = [...snapshot.docs].sort((a, b) => {
          const aTime = a.data().createdAt?.toMillis?.() ?? 0;
          const bTime = b.data().createdAt?.toMillis?.() ?? 0;
          return bTime - aTime;
        })[0];
        if (latest) setUploadJobId(latest.id);
      },
    );
  }, []);
  useEffect(() => {
    try {
      if (uploadJobId)
        window.localStorage.setItem(VIDEO_JOB_STORAGE_KEY, uploadJobId);
      else window.localStorage.removeItem(VIDEO_JOB_STORAGE_KEY);
    } catch {
      // Statusen fungerar fortfarande under den aktuella sessionen.
    }
  }, [uploadJobId]);
  useEffect(() => {
    if (!uploadJobId) return;
    return onSnapshot(doc(db, "videoJobs", uploadJobId), (snapshot) => {
      const job = snapshot.data();
      if (!job) {
        setUploadJobId("");
        setUploadProgress(0);
        setUploadStatus("");
        return;
      }
      if (job.status === "pending")
        setUploadStatus("Filmen väntar på säker omkodning.");
      if (job.status === "processing")
        setUploadStatus("Filmen kodas om till Samsung-anpassad 4K…");
      if (job.status === "ready") {
        const name = job.originalName || "Den nya filmen";
        setUploadStatus(`Klart! ${name} är uppladdad, publicerad och visas nu på skärmen.`);
        setUploadProgress(0);
      }
      if (job.status === "failed")
        setUploadStatus(`Omkodningen misslyckades: ${job.error ?? "okänt fel"}`);
      if (job.status !== "ready" && typeof job.progress === "number")
        setUploadProgress(job.progress);
    });
  }, [uploadJobId]);
  async function submit(e: FormEvent) {
    e.preventDefault();
    await setDoc(doc(db, "settings", "display"), {
      infoFontFamily: form.infoFontFamily,
      openingHoursFontFamily: form.openingHoursFontFamily,
      messageRotationTime: form.messageRotationTime,
    }, { merge: true });
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }
  async function triggerVideoWorkflow() {
    if (!VIDEO_TRIGGER_URL) return;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const response = await fetch(VIDEO_TRIGGER_URL, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`Worker svarade ${response.status}`);
      setUploadStatus("Omkodningen startar nu…");
    } catch (error) {
      console.warn("Kunde inte starta GitHub-jobbet direkt", error);
      setUploadStatus("Filmen är köad för omkodning.");
    }
  }
  async function uploadPresentation(file: File) {
    const isVideo = file.name.toLowerCase().endsWith(".mp4");
    const isPptx = file.name.toLowerCase().endsWith(".pptx");
    if (!isVideo && !isPptx) {
      setUploadStatus("Välj en MP4-film eller PowerPoint-fil i PPTX-format.");
      return;
    }
    const maxSize = isVideo ? VIDEO_MAX_SIZE : PPTX_MAX_SIZE;
    if (file.size > maxSize) {
      setUploadStatus(
        `Filen är större än ${isVideo ? 100 : 25} MB. Komprimera filen och försök igen.`,
      );
      return;
    }
    setUploading(true);
    setUploadProgress(2);
    setUploadStatus("Läser presentationen…");
    const previousId = form.presentationId;
    const presentationId = `deck-${Date.now()}`;
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const chunkCount = Math.ceil(bytes.byteLength / PRESENTATION_CHUNK_SIZE);
      await setDoc(doc(db, "presentations", presentationId), {
        name: file.name,
        size: file.size,
        chunkCount,
        type: isVideo ? "video" : "pptx",
        contentType: file.type || (isVideo ? "video/mp4" : "application/vnd.openxmlformats-officedocument.presentationml.presentation"),
        createdAt: serverTimestamp(),
      });
      for (let start = 0; start < chunkCount; start += PRESENTATION_BATCH_SIZE) {
        const batch = writeBatch(db);
        for (let i = start; i < Math.min(start + PRESENTATION_BATCH_SIZE, chunkCount); i++) {
          const chunk = bytes.slice(
            i * PRESENTATION_CHUNK_SIZE,
            Math.min((i + 1) * PRESENTATION_CHUNK_SIZE, bytes.byteLength),
          );
          batch.set(
            doc(
              db,
              "presentations",
              presentationId,
              "chunks",
              String(i).padStart(4, "0"),
            ),
            { index: i, data: Bytes.fromUint8Array(chunk) },
          );
        }
        setUploadStatus(
          `Laddar upp presentationen… ${Math.round((Math.min(start + PRESENTATION_BATCH_SIZE, chunkCount) / chunkCount) * 100)} %`,
        );
        await batch.commit();
        setUploadProgress(
          5 + Math.round((Math.min(start + PRESENTATION_BATCH_SIZE, chunkCount) / chunkCount) * 30),
        );
      }
      if (isVideo) {
        const jobId = `video-${Date.now()}`;
        await setDoc(doc(db, "videoJobs", jobId), {
          presentationId,
          originalName: file.name,
          status: "pending",
          progress: 35,
          createdAt: serverTimestamp(),
          requestedBy: auth.currentUser?.uid ?? "unknown",
        });
        setUploadJobId(jobId);
        void triggerVideoWorkflow();
      }
      const next = {
        presentationId,
        presentationName: file.name,
        presentationType: isVideo ? "video" as const : "pptx" as const,
        slides: [],
      };
      await setDoc(doc(db, "settings", "display"), next, { merge: true });
      setForm((current) => ({ ...current, ...next }));
      setUploadStatus(
        isVideo
          ? `${file.name} är uppladdad. Den kodas om och publiceras automatiskt inom några minuter.`
          : `${file.name} är publicerad.`,
      );
      if (!isVideo) setUploadProgress(100);
      if (previousId && previousId !== presentationId)
        removePresentation(previousId).catch(() => undefined);
    } catch (error) {
      console.error("PPTX-uppladdningen misslyckades", error);
      setUploadStatus(
        error instanceof Error && error.message.includes("resource-exhausted")
          ? "Uppladdningen blev överbelastad och avbröts. Försök ladda upp filmen igen."
          : "Uppladdningen misslyckades. Försök igen.",
      );
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  }
  return (
    <>
      <header className="page-header">
        <div>
          <p className="kicker">Informationsskärm</p>
          <h1>Presentation</h1>
        </div>
      </header>
      <div className="settings-grid">
        <form className="editor-card" onSubmit={submit}>
          <section className="presentation-upload">
            <h2>Presentationsfilm</h2>
            <p>
              Ladda upp PowerPoints exporterade MP4. Filmen köas för säker
              omkodning och publiceras automatiskt när den är klar.
            </p>
            <label className="button secondary upload-button">
              <Upload aria-hidden="true" />
              {uploading ? "Laddar upp…" : "Välj MP4-film"}
              <input
                type="file"
                accept="video/mp4,.mp4"
                disabled={uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadPresentation(file);
                  event.target.value = "";
                }}
              />
            </label>
            {uploadStatus && (
              <div className="upload-progress" role="status">
                <div className="upload-status">
                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <Clock3 aria-hidden="true" />
                  )}
                  <span>{uploadStatus}</span>
                  {uploadProgress > 0 && <strong>{uploadProgress} %</strong>}
                </div>
                {uploadProgress > 0 && (
                  <progress
                    aria-label="Publiceringsförlopp"
                    max="100"
                    value={uploadProgress}
                  />
                )}
                <div className="upload-steps" aria-hidden="true">
                  <span className={uploadProgress >= 5 ? "is-done" : ""}>Uppladdning</span>
                  <span className={uploadProgress >= 35 ? "is-done" : ""}>Kö</span>
                  <span className={uploadProgress >= 40 ? "is-done" : ""}>Omkodning</span>
                  <span className={uploadProgress >= 95 ? "is-done" : ""}>Publicering</span>
                </div>
              </div>
            )}
          </section>
          <section className="font-settings">
            <div>
              <h2>Typsnitt</h2>
              <p>Välj typsnitt separat för information och öppettider.</p>
            </div>
            <div className="two-col">
              <label>
                Information
                <select
                  value={form.infoFontFamily}
                  style={{ fontFamily: displayFontStack(form.infoFontFamily) }}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      infoFontFamily: e.target.value as DisplaySettings["infoFontFamily"],
                    })
                  }
                >
                  {DISPLAY_FONT_OPTIONS.map((font) => (
                    <option key={font.value} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Öppettidsruta
                <select
                  value={form.openingHoursFontFamily}
                  style={{
                    fontFamily: displayFontStack(form.openingHoursFontFamily),
                  }}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      openingHoursFontFamily: e.target
                        .value as DisplaySettings["openingHoursFontFamily"],
                    })
                  }
                >
                  {DISPLAY_FONT_OPTIONS.map((font) => (
                    <option key={font.value} value={font.value}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <div className="two-col">
            <label>
              Rotationstid för informationsmeddelanden (sekunder)
              <input
                type="number"
                min="3"
                max="300"
                value={form.messageRotationTime}
                onChange={(e) =>
                  setForm({ ...form, messageRotationTime: +e.target.value })
                }
              />
            </label>
          </div>
          <button className="button primary">Spara inställningar</button>
          {saved && (
            <span className="save-note" role="status">
              Inställningarna är sparade.
            </span>
          )}
        </form>
        <aside className="preview-card preview-open">
          <div className="preview-label">
            <span>Förhandsvisning</span>
            <span>16:9</span>
          </div>
          <div className="preview-frame">
            <DisplayCanvas settings={form} messages={messages} preview />
          </div>
        </aside>
      </div>
    </>
  );
}
