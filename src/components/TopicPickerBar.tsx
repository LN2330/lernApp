import React, { useMemo } from 'react';
import { Upload } from 'lucide-react';
import { ChildWorkspaceData, Material } from '../types';

interface TopicPickerBarProps {
  workspace: ChildWorkspaceData;
  subjectId: string;
  topicId: string;
  onChangeSubject: (subjectId: string) => void;
  onChangeTopic: (topicId: string) => void;
  onGoUpload: (subjectId: string, topicId: string) => void;
  allowEmptyMaterial?: boolean;
}

export function combineMaterialsText(materials: Material[]): string {
  return materials
    .map((m, idx) => `--- Material ${idx + 1}: ${m.title} ---\n${m.extractedText}`)
    .join('\n\n');
}

export const TopicPickerBar: React.FC<TopicPickerBarProps> = ({
  workspace,
  subjectId,
  topicId,
  onChangeSubject,
  onChangeTopic,
  onGoUpload,
  allowEmptyMaterial = false,
}) => {
  const topicsForSubject = useMemo(
    () => workspace.topics.filter((t) => t.subjectId === subjectId),
    [workspace.topics, subjectId]
  );

  const materialsForTopic = useMemo(
    () => workspace.materials.filter((m) => m.topicId === topicId),
    [workspace.materials, topicId]
  );

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] p-5">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            Schulfach
          </label>
          <select
            value={subjectId}
            onChange={(e) => {
              const nextSubj = e.target.value;
              onChangeSubject(nextSubj);
              const firstTopic = workspace.topics.find((t) => t.subjectId === nextSubj);
              onChangeTopic(firstTopic?.id || '');
            }}
            className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white"
          >
            {workspace.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            Thema / Unterrichtseinheit
          </label>
          {topicsForSubject.length > 0 ? (
            <select
              value={topicId}
              onChange={(e) => onChangeTopic(e.target.value)}
              className="w-full min-h-[46px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-900 dark:text-white"
            >
              {topicsForSubject.map((t) => {
                const count = workspace.materials.filter((m) => m.topicId === t.id).length;
                return (
                  <option key={t.id} value={t.id}>
                    {t.title} ({count} {count === 1 ? 'Material' : 'Materialien'})
                  </option>
                );
              })}
            </select>
          ) : (
            <div className="min-h-[46px] flex items-center text-sm text-amber-700 dark:text-amber-400">
              Noch kein Thema in diesem Fach angelegt.
            </div>
          )}
        </div>
      </div>

      {!allowEmptyMaterial && (topicsForSubject.length === 0 || materialsForTopic.length === 0) && (
        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Für dieses Thema gibt es noch keine hochgeladenen Unterrichtsinhalte. Lade zuerst ein Foto, eine PDF oder Notizen hoch.
          </p>
          <button
            type="button"
            onClick={() => onGoUpload(subjectId, topicId)}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            Material hochladen
          </button>
        </div>
      )}
    </div>
  );
};
