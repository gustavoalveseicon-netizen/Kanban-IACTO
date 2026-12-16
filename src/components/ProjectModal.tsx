import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { DEFAULT_WIP_LIMITS, ProjectDoc, WipLimits } from '../types/kanban';
import { BLUEPRINT_LIMITS, sanitizeProjectCode, sanitizeWipLimits } from '../lib/validation';

interface ProjectModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  initialProject?: ProjectDoc | null;
  onClose: () => void;
  onSave: (data: { name: string; code: string; description: string; wipLimits: WipLimits }) => Promise<void>;
  onDelete?: () => Promise<void>;
}

export function ProjectModal({
  isOpen,
  mode,
  initialProject,
  onClose,
  onSave,
  onDelete,
}: ProjectModalProps) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('IAC');
  const [description, setDescription] = useState('');
  const [wipLimits, setWipLimits] = useState<WipLimits>(DEFAULT_WIP_LIMITS);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setConfirmDelete(false);
    setError(null);
    if (mode === 'edit' && initialProject) {
      setName(initialProject.name);
      setCode(initialProject.code);
      setDescription(initialProject.description);
      setWipLimits(initialProject.wipLimits || DEFAULT_WIP_LIMITS);
    } else {
      setName('');
      setCode('IAC');
      setDescription('');
      setWipLimits(DEFAULT_WIP_LIMITS);
    }
  }, [isOpen, mode, initialProject]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Informe um nome para o projeto.');
      return;
    }
    const cleanCode = sanitizeProjectCode(code);
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: trimmedName.slice(0, BLUEPRINT_LIMITS.PROJECT_NAME_MAX),
        code: cleanCode,
        description: description.trim().slice(0, BLUEPRINT_LIMITS.PROJECT_DESC_MAX),
        wipLimits: sanitizeWipLimits(wipLimits),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar projeto.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!onDelete) return;
    setSaving(true);
    try {
      await onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir projeto.');
    } finally {
      setSaving(false);
    }
  }

  const wipFields: { key: keyof WipLimits; label: string }[] = [
    { key: 'backlog', label: 'Backlog' },
    { key: 'ready', label: 'Ready' },
    { key: 'inProgress', label: 'In-progress' },
    { key: 'blocked', label: 'Blocked' },
    { key: 'inReview', label: 'In-review' },
    { key: 'done', label: 'Done' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {mode === 'create' ? 'Novo Projeto Kanban' : 'Configurações do Projeto'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[82vh] overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Nome do Projeto
              </label>
              <input
                type="text"
                required
                maxLength={BLUEPRINT_LIMITS.PROJECT_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Plataforma Iacto Core"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Sigla (2-8 letras)
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={BLUEPRINT_LIMITS.PROJECT_CODE_MAX}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="IAC"
                className="w-full px-3.5 py-2 text-sm font-mono uppercase bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Escopo e Objetivo
            </label>
            <textarea
              rows={2}
              maxLength={BLUEPRINT_LIMITS.PROJECT_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descreva os entregáveis e métricas deste quadro..."
              className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Limites de WIP por Estágio
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Use 0 para ilimitado
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {wipFields.map((f) => (
                <div key={f.key}>
                  <label className="block text-xs text-slate-600 dark:text-slate-400 mb-1">
                    {f.label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={wipLimits[f.key]}
                    onChange={(e) =>
                      setWipLimits((prev) => ({
                        ...prev,
                        [f.key]: Math.max(0, Math.min(500, parseInt(e.target.value || '0', 10) || 0)),
                      }))
                    }
                    className="w-full px-3 py-1.5 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            {mode === 'edit' && onDelete ? (
              <div>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Excluir Projeto
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmDelete}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Confirmar Exclusão
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saving ? 'Salvando...' : mode === 'create' ? 'Criar Projeto' : 'Salvar Alterações'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
