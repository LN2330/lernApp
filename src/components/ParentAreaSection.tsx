import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Sliders,
  Upload,
} from 'lucide-react';
import {
  AvatarKey,
  ChildProfile,
  ChildWorkspaceData,
  FamilyDoc,
  GradingScale,
  SCHOOL_TYPES,
} from '../types';
import {
  exportAllDataJson,
  hashPin,
  importAllDataJson,
  loadChildWorkspace,
} from '../lib/storageService';
import { ChildAvatar } from './SubjectIcon';

interface ParentAreaSectionProps {
  uid: string;
  family: FamilyDoc;
  childrenList: ChildProfile[];
  onUpdateChild: (
    childId: string,
    updates: {
      firstName: string;
      gradeLevel: number;
      schoolType?: string;
      avatarKey: AvatarKey;
      accentColor: string;
    }
  ) => Promise<void>;
  onUpdateFamily: (updates: { gradingScale?: GradingScale; parentPinHash?: string }) => Promise<void>;
  onDataRestored?: (restored: { family: FamilyDoc; children: ChildProfile[] }) => void;
}

export const ParentAreaSection: React.FC<ParentAreaSectionProps> = ({
  uid,
  family,
  childrenList,
  onUpdateChild,
  onUpdateFamily,
  onDataRestored,
}) => {
  const [unlocked, setUnlocked] = useState(!family.parentPinHash);
  const [pinEntry, setPinEntry] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [workspaces, setWorkspaces] = useState<Record<string, ChildWorkspaceData>>({});
  const [loadingData, setLoadingData] = useState(false);

  const [backupMessage, setBackupMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Grading scale state
  const [scale, setScale] = useState<GradingScale>(family.gradingScale);
  const [savingScale, setSavingScale] = useState(false);
  const [scaleSaved, setScaleSaved] = useState(false);

  // PIN setup state
  const [newPin, setNewPin] = useState('');
  const [pinSavedMsg, setPinSavedMsg] = useState<string | null>(null);

  // Child profile edit state
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editGrade, setEditGrade] = useState(5);
  const [editSchool, setEditSchool] = useState('');
  const [savingChild, setSavingChild] = useState(false);

  useEffect(() => {
    setScale(family.gradingScale);
  }, [family.gradingScale]);

  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    setLoadingData(true);
    Promise.all(
      childrenList.map(async (c) => {
        const data = await loadChildWorkspace(uid, c.id);
        return [c.id, data] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const map: Record<string, ChildWorkspaceData> = {};
        entries.forEach(([id, data]) => {
          map[id] = data;
        });
        setWorkspaces(map);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [unlocked, uid, childrenList]);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!family.parentPinHash) {
      setUnlocked(true);
      return;
    }
    const candidate = await hashPin(pinEntry.trim(), uid);
    if (candidate === family.parentPinHash) {
      setUnlocked(true);
      setPinError(null);
    } else {
      setPinError('Die eingegebene Eltern-PIN stimmt nicht.');
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(newPin.trim())) {
      setPinSavedMsg('Bitte genau 4 Ziffern eingeben (z. B. 2468).');
      return;
    }
    const hashed = await hashPin(newPin.trim(), uid);
    await onUpdateFamily({ parentPinHash: hashed });
    setNewPin('');
    setPinSavedMsg('Eltern-PIN gespeichert.');
  };

  const handleSaveScale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingScale(true);
    setScaleSaved(false);
    try {
      await onUpdateFamily({ gradingScale: scale });
      setScaleSaved(true);
    } finally {
      setSavingScale(false);
    }
  };

  const openChildEdit = (c: ChildProfile) => {
    setEditingChildId(c.id);
    setEditName(c.firstName);
    setEditGrade(c.gradeLevel);
    setEditSchool(c.schoolType || '');
  };

  const handleSaveChild = async (c: ChildProfile) => {
    if (!editName.trim()) return;
    setSavingChild(true);
    try {
      await onUpdateChild(c.id, {
        firstName: editName.trim(),
        gradeLevel: editGrade,
        schoolType: editSchool || undefined,
        avatarKey: c.avatarKey,
        accentColor: c.accentColor,
      });
      setEditingChildId(null);
    } finally {
      setSavingChild(false);
    }
  };

  const handleExportBackup = () => {
    try {
      const json = exportAllDataJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mein-lerncampus-backup-${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBackupMessage({ type: 'ok', text: 'Backup erfolgreich heruntergeladen.' });
    } catch (err) {
      setBackupMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Backup konnte nicht erstellt werden.',
      });
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result !== 'string') {
          throw new Error('Datei konnte nicht gelesen werden.');
        }
        const restored = importAllDataJson(reader.result);
        onDataRestored?.(restored);
        setBackupMessage({ type: 'ok', text: 'Backup erfolgreich wiederhergestellt.' });
      } catch (err) {
        setBackupMessage({
          type: 'err',
          text: err instanceof Error ? err.message : 'Backup konnte nicht importiert werden.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  if (!unlocked) {
    return (
      <div className="max-w-md mx-auto mt-10 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="mt-4 text-2xl font-extrabold font-display text-slate-900 dark:text-white">
          Elternbereich geschützt
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Gib die 4-stellige Eltern-PIN ein, um Lernfortschritte, Probeklassenarbeiten und Einstellungen zu öffnen.
        </p>
        <form onSubmit={(e) => void handleVerifyPin(e)} className="mt-6 space-y-4">
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            placeholder="4-stellige PIN"
            value={pinEntry}
            onChange={(e) => setPinEntry(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="w-full min-h-[52px] text-center tracking-[0.5em] font-mono-tabular text-xl rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
          />
          {pinError && <p className="text-sm text-rose-600 dark:text-rose-400">{pinError}</p>}
          <button
            type="submit"
            className="w-full min-h-[48px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold"
          >
            Elternbereich entsperren
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-400 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Elternbereich
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
            Lernfortschritte & Einstellungen
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Übersicht für beide Kinder (strikt getrennte Datenspeicherung), konfigurierbarer Notenschlüssel und Eltern-PIN.
          </p>
        </div>
      </div>

      {/* Comparative Children Overview */}
      {loadingData ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-10 text-center">
          <Loader2 className="w-8 h-8 text-blue-700 animate-spin mx-auto" />
          <p className="mt-3 text-sm text-slate-500">Lade Lernstände beider Kinder…</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {childrenList.map((c) => {
            const ws = workspaces[c.id];
            const avgAcc =
              ws && ws.attempts.length > 0
                ? Math.round(ws.attempts.reduce((s, a) => s + a.scorePercent, 0) / ws.attempts.length)
                : null;
            const avgGrade =
              ws && ws.exams.length > 0
                ? (ws.exams.reduce((s, e) => s + e.grade, 0) / ws.exams.length).toFixed(1)
                : null;
            const weakTopics = ws ? ws.topics.filter((t) => t.needsReview) : [];
            const isEditing = editingChildId === c.id;

            return (
              <section
                key={c.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <ChildAvatar avatarKey={c.avatarKey} firstName={c.firstName} size="md" />
                    <div>
                      <h2 className="text-xl font-bold font-display text-slate-900 dark:text-white">
                        {c.firstName}
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Klasse {c.gradeLevel}
                        {c.schoolType ? ` · ${c.schoolType}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => (isEditing ? setEditingChildId(null) : openChildEdit(c))}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    {isEditing ? 'Abbrechen' : 'Profil ändern'}
                  </button>
                </div>

                {isEditing && (
                  <div className="rounded-xl bg-[#F7F9FC] dark:bg-slate-900/60 p-4 space-y-3 border border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-xs font-semibold mb-1">Vorname</label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">Klassenstufe</label>
                        <select
                          value={editGrade}
                          onChange={(e) => setEditGrade(Number(e.target.value))}
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        >
                          {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                            <option key={g} value={g}>
                              Klasse {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">Schulform</label>
                        <select
                          value={editSchool}
                          onChange={(e) => setEditSchool(e.target.value)}
                          className="w-full min-h-[42px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        >
                          <option value="">Keine Angabe</option>
                          {SCHOOL_TYPES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingChild}
                      onClick={() => void handleSaveChild(c)}
                      className="min-h-[42px] px-4 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                    >
                      {savingChild ? 'Speichert…' : 'Profil speichern'}
                    </button>
                  </div>
                )}

                {ws && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-xs text-slate-500">Materialien</p>
                        <p className="text-lg font-bold font-mono-tabular">{ws.materials.length}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Lernrunden</p>
                        <p className="text-lg font-bold font-mono-tabular">{ws.attempts.length}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Genauigkeit</p>
                        <p className="text-lg font-bold font-mono-tabular">
                          {avgAcc !== null ? `${avgAcc}%` : '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Ø Arbeit</p>
                        <p className="text-lg font-bold font-mono-tabular">
                          {avgGrade ? `Note ${avgGrade}` : '—'}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Letzte Probeklassenarbeiten
                      </p>
                      {ws.exams.length === 0 ? (
                        <p className="mt-1 text-sm text-slate-500">Noch keine Probeklassenarbeit geschrieben.</p>
                      ) : (
                        <ul className="mt-2 space-y-1.5 text-sm">
                          {ws.exams.slice(0, 4).map((ex) => (
                            <li key={ex.id} className="flex items-center justify-between gap-2">
                              <span className="truncate text-slate-800 dark:text-slate-200">{ex.title}</span>
                              <span className="font-mono-tabular font-semibold text-blue-700 dark:text-blue-400 shrink-0">
                                {ex.gradeLabel} ({ex.percentage}%)
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    {weakTopics.length > 0 && (
                      <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200">
                        <p className="font-semibold">Unsichere Themen (Wiederholung empfohlen):</p>
                        <p className="mt-1">
                          {weakTopics.map((t) => `${t.title} (${t.masteryPercent}%)`).join(' · ')}
                        </p>
                      </div>
                    )}
                  </>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Configurable German Grading Scale & Parent PIN */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={(e) => void handleSaveScale(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Notenschlüssel für Probeklassenarbeiten
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Lege fest, ab welcher Prozentzahl welche deutsche Schulnote vergeben wird.
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(
              [
                ['grade1', 'Note 1 (Sehr gut) ab %'],
                ['grade2', 'Note 2 (Gut) ab %'],
                ['grade3', 'Note 3 (Befr.) ab %'],
                ['grade4', 'Note 4 (Ausr.) ab %'],
                ['grade5', 'Note 5 (Mang.) ab %'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {label}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={scale[field]}
                  onChange={(e) =>
                    setScale((prev) => ({ ...prev, [field]: Math.max(1, Math.min(100, Number(e.target.value))) }))
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular text-sm"
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            {scaleSaved ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                <Check className="w-4 h-4" /> Notenschlüssel gespeichert
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={savingScale}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
            >
              <Save className="w-4 h-4" />
              {savingScale ? 'Speichert…' : 'Speichern'}
            </button>
          </div>
        </form>

        <form
          onSubmit={(e) => void handleSavePin(e)}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              Eltern-PIN für Tablet-Schutz
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {family.parentPinHash
              ? 'Eine Eltern-PIN ist aktiv. Du kannst sie hier jederzeit durch eine neue 4-stellige PIN ersetzen.'
              : 'Optional: Schütze den Elternbereich auf dem Familien-Tablet mit einer 4-stelligen PIN.'}
          </p>

          <div className="flex gap-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Neue 4-stellige PIN"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              className="flex-1 min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono-tabular text-base tracking-widest"
            />
            <button
              type="submit"
              className="min-h-[46px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold whitespace-nowrap"
            >
              PIN festlegen
            </button>
          </div>
          {pinSavedMsg && <p className="text-xs font-medium text-blue-700 dark:text-blue-400">{pinSavedMsg}</p>}
        </form>
      </div>

      {/* Local Data Backup Export & Import */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-blue-700 dark:text-blue-400" />
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
            Lokale Datensicherung (Backup)
          </h2>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Alle Profile, Fächer, Materialien, Lernkarten und Ergebnisse werden lokal auf diesem Gerät gespeichert – ganz ohne Cloud-Konto. Mit einem Backup kannst du jederzeit eine Sicherungskopie anlegen oder die Daten auf ein anderes Tablet übertragen.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold"
          >
            <Download className="w-4 h-4" />
            Backup herunterladen
          </button>

          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={handleImportBackup}
          />
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold"
          >
            <Upload className="w-4 h-4" />
            Backup wiederherstellen
          </button>
        </div>

        {backupMessage && (
          <p
            className={`text-xs font-medium ${
              backupMessage.type === 'ok'
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {backupMessage.text}
          </p>
        )}
      </section>
    </div>
  );
};
