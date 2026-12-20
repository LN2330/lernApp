import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Upload,
  Users,
} from 'lucide-react';
import { AvatarKey, ChildProfile, SCHOOL_TYPES } from '../types';
import { ChildAvatar, HERO_BANNER_SRC } from './SubjectIcon';
import { PWAInstallButton } from './PWAControls';

interface WelcomeViewProps {
  onStartSetup: () => void;
  onImportBackup: (rawJson: string) => void;
  importError: string | null;
}

export const WelcomeView: React.FC<WelcomeViewProps> = ({
  onStartSetup,
  onImportBackup,
  importError,
}) => {
  const [heroError, setHeroError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <span className="text-xl font-bold font-display tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          Mein LernCampus
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center">
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
            Persönlicher digitaler Nachhilfelehrer
          </p>
          <h1 className="mt-3 text-4xl lg:text-5xl font-extrabold font-display tracking-tight text-slate-900 dark:text-white leading-[1.12]">
            Aus eigenen Heften werden persönliche Lernhilfen.
          </h1>
          <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
            Ladet Fotos von Schulheften, Arbeitsblättern oder PDFs hoch. Mein LernCampus erkennt den Unterrichtsstoff, lässt ihn prüfen und erstellt daraus passende Abfragen, Übungen, Probeklassenarbeiten und Lernkarten – strikt getrennt für zwei Kinder.
          </p>

          <div className="mt-8 space-y-3 text-sm text-slate-700 dark:text-slate-300">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Zwei getrennte Kinderprofile plus geschützter Elternbereich</span>
            </div>
            <div className="flex items-center gap-3">
              <BookOpenCheck className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Lernt exakt aus dem tatsächlich behandelten Unterrichtsstoff</span>
            </div>
            <div className="flex items-center gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span>Direkt startklar ohne Anmeldung – Daten bleiben lokal auf dem Gerät</span>
            </div>
          </div>

          {importError && (
            <div className="mt-6 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
              {importError}
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onStartSetup}
              className="inline-flex items-center justify-center gap-3 min-h-[52px] px-7 py-3.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-base font-semibold shadow-sm transition-colors"
            >
              <span>Jetzt starten & Profile anlegen</span>
              <ArrowRight className="w-5 h-5" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleFileChange}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 min-h-[52px] px-5 py-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-semibold transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>Backup laden</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 flex">
          <div className="w-full rounded-3xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] flex flex-col">
            {!heroError ? (
              <img
                src={HERO_BANNER_SRC}
                alt="Aufgeräumter Lerntisch mit Schulheft, Büchern und Füller im Tageslicht"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-72 lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-72 lg:h-full flex flex-col items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 dark:from-slate-800 dark:to-slate-900 p-8 text-center">
                <GraduationCap className="w-16 h-16 text-blue-700 dark:text-blue-400" />
                <p className="mt-4 font-display text-lg font-bold text-slate-800 dark:text-slate-100">
                  Mein LernCampus
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

interface OnboardingSetupProps {
  onCreateChildren: (
    profiles: Array<{
      slot: 1 | 2;
      firstName: string;
      gradeLevel: number;
      schoolType?: string;
      avatarKey: AvatarKey;
      accentColor: string;
    }>
  ) => Promise<void>;
  saving: boolean;
}

export const OnboardingSetup: React.FC<OnboardingSetupProps> = ({ onCreateChildren, saving }) => {
  const [child1Name, setChild1Name] = useState('');
  const [child1Grade, setChild1Grade] = useState(5);
  const [child1School, setChild1School] = useState('Gymnasium');

  const [child2Name, setChild2Name] = useState('');
  const [child2Grade, setChild2Grade] = useState(3);
  const [child2School, setChild2School] = useState('Grundschule');

  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!child1Name.trim() || !child2Name.trim()) {
      setFormError('Bitte gib für beide Kinder einen Vornamen ein.');
      return;
    }
    setFormError(null);
    await onCreateChildren([
      {
        slot: 1,
        firstName: child1Name.trim(),
        gradeLevel: child1Grade,
        schoolType: child1School || undefined,
        avatarKey: 'fox',
        accentColor: '#1D4ED8',
      },
      {
        slot: 2,
        firstName: child2Name.trim(),
        gradeLevel: child2Grade,
        schoolType: child2School || undefined,
        avatarKey: 'owl',
        accentColor: '#059669',
      },
    ]);
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-4xl rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 sm:p-10">
        <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">Einrichtung in 1 Minute</p>
        <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold font-display text-slate-900 dark:text-white">
          Lege die zwei Kinderprofile an
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Jedes Kind erhält eigene Fächer, Materialien, Lernkarten und einen eigenen Lernfortschritt. Alle Angaben können später im Elternbereich angepasst werden.
        </p>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-8 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Kind 1 */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 bg-[#F7F9FC] dark:bg-slate-900/50">
              <div className="flex items-center gap-4">
                <ChildAvatar avatarKey="fox" firstName={child1Name || 'Kind 1'} size="md" />
                <div>
                  <h2 className="text-lg font-bold font-display">Kind 1</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Eigenes Profil & Fächer</p>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Vorname
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    placeholder="z. B. Mia"
                    value={child1Name}
                    onChange={(e) => setChild1Name(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Klassenstufe
                    </label>
                    <select
                      value={child1Grade}
                      onChange={(e) => setChild1Grade(Number(e.target.value))}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                        <option key={g} value={g}>
                          Klasse {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Schulform (opt.)
                    </label>
                    <select
                      value={child1School}
                      onChange={(e) => setChild1School(e.target.value)}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
              </div>
            </div>

            {/* Kind 2 */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700/80 p-5 bg-[#F7F9FC] dark:bg-slate-900/50">
              <div className="flex items-center gap-4">
                <ChildAvatar avatarKey="owl" firstName={child2Name || 'Kind 2'} size="md" />
                <div>
                  <h2 className="text-lg font-bold font-display">Kind 2</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Eigenes Profil & Fächer</p>
                </div>
              </div>
              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Vorname
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    placeholder="z. B. Noah"
                    value={child2Name}
                    onChange={(e) => setChild2Name(e.target.value)}
                    className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Klassenstufe
                    </label>
                    <select
                      value={child2Grade}
                      onChange={(e) => setChild2Grade(Number(e.target.value))}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {Array.from({ length: 13 }, (_, i) => i + 1).map((g) => (
                        <option key={g} value={g}>
                          Klasse {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      Schulform (opt.)
                    </label>
                    <select
                      value={child2School}
                      onChange={(e) => setChild2School(e.target.value)}
                      className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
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
              </div>
            </div>
          </div>

          {formError && (
            <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{formError}</p>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Standardfächer (Deutsch, Englisch, Mathe, Physik, Biologie, Geschichte, Erdkunde) werden automatisch vorbereitet.
            </p>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[50px] px-7 py-3 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white font-semibold text-base transition-colors whitespace-nowrap shrink-0"
            >
              {saving ? 'Profile werden erstellt…' : 'Profile speichern & starten'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ProfilePickerProps {
  childrenList: ChildProfile[];
  onSelectChild: (child: ChildProfile) => void;
  onOpenParentArea: () => void;
}

export const ProfilePicker: React.FC<ProfilePickerProps> = ({
  childrenList,
  onSelectChild,
  onOpenParentArea,
}) => {
  return (
    <div className="min-h-screen bg-[#F7F9FC] dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-3xl text-center">
        <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">Mein LernCampus</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold font-display text-slate-900 dark:text-white">
          Wer lernt heute?
        </h1>
        <p className="mt-2 text-base text-slate-600 dark:text-slate-300">
          Wähle dein Profil aus. Deine Fächer, Lernkarten und Ergebnisse bleiben ganz für dich getrennt.
        </p>

        <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 gap-6">
          {childrenList.map((child) => (
            <button
              key={child.id}
              type="button"
              onClick={() => onSelectChild(child)}
              className="group rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 p-8 text-left transition-all active:scale-[0.99] flex flex-col items-center text-center"
            >
              <ChildAvatar avatarKey={child.avatarKey} firstName={child.firstName} size="lg" />
              <h2 className="mt-5 text-2xl font-bold font-display text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                {child.firstName}
              </h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Klasse {child.gradeLevel}
                {child.schoolType ? ` · ${child.schoolType}` : ''}
              </p>
              <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-400">
                Lernbereich öffnen
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </span>
            </button>
          ))}
        </div>

        <div className="mt-10">
          <button
            type="button"
            onClick={onOpenParentArea}
            className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131C31] hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            Elternbereich öffnen
          </button>
        </div>
      </div>
    </div>
  );
};
