import { useState } from 'react';
import { ArrowRight, BarChart3, CheckCircle2, FileSpreadsheet, Layers, Moon, Sun } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

interface LoginScreenProps {
  isDark: boolean;
  onToggleTheme: () => void;
  offlineWarning: boolean;
}

export function LoginScreen({ isDark, onToggleTheme, offlineWarning }: LoginScreenProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  async function handleGoogleLogin() {
    setLoading(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível concluir o login com Google.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('A janela de login do Google foi fechada antes da conclusão.');
      } else if (msg.includes('popup-blocked')) {
        setErrorMsg('O navegador bloqueou o pop-up de login. Permita pop-ups para continuar.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 items-stretch bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Left column: Brand + Value Proposition + Google Auth */}
      <div className="flex flex-col justify-between p-8 sm:p-12 lg:p-16">
        <div className="flex items-center justify-between gap-4">
          <span className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            Kanban Iacto
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Ativar tema claro' : 'Ativar tema escuro'}
            className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{isDark ? 'Tema Claro' : 'Tema Escuro'}</span>
          </button>
        </div>

        <div className="my-auto py-12 max-w-xl">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400 tracking-wide mb-3">
            Gestão de Entregas de Projetos
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.12] mb-5"
            style={{ textWrap: 'balance' }}
          >
            Controle total do fluxo de entregas em tempo real
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed mb-8">
            Organize sprints e projetos nas 6 etapas de fluxo contínuo — Backlog, Ready, In-progress, Blocked, In-review e Done — com gráficos de produtividade ao vivo e relatórios executivos prontos para auditoria.
          </p>

          {offlineWarning && (
            <div className="mb-6 p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
              Conexão com o banco em modo limitado. Verifique sua rede antes de autenticar.
            </div>
          )}

          {errorMsg && (
            <div className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading}
            className="inline-flex items-center justify-center gap-3 px-6 py-3.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
              />
            </svg>
            <span>{loading ? 'Autenticando com Google...' : 'Entrar com Google'}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>6 Estágios</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Limites WIP por coluna, rastreio de bloqueios e checklist de subtarefas.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                <BarChart3 className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Fluxo ao Vivo</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                CFD, Burndown de Story Points, Lead Time e Vazão semanal em tempo real.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                <FileSpreadsheet className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>Relatórios CSV</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Auditoria completa de SLA, horas estimadas vs reais e exportação direta.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Acesso protegido via Google OAuth</span>
          <span aria-hidden="true">·</span>
          <span>Sincronização em tempo real</span>
          <span aria-hidden="true">·</span>
          <span>Dados isolados por conta</span>
        </div>
      </div>

      {/* Right column: Full-bleed Architectural Engineering Workspace Visual */}
      <div className="relative min-h-[360px] lg:h-full overflow-hidden bg-slate-900">
        {!imgFailed ? (
          <img
            src="/src/assets/images/iacto_control_room_1797419318718.jpg"
            alt="Estação de engenharia e controle de entregas de projetos Iacto"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-slate-950/15" />

        <div className="absolute bottom-8 left-8 right-8 sm:bottom-12 sm:left-12 sm:right-12 text-white">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 mb-3">
            <span>Backlog</span>
            <span aria-hidden="true">·</span>
            <span>Ready</span>
            <span aria-hidden="true">·</span>
            <span>In-progress</span>
            <span aria-hidden="true">·</span>
            <span>Blocked</span>
            <span aria-hidden="true">·</span>
            <span>In-review</span>
            <span aria-hidden="true">·</span>
            <span>Done</span>
          </div>
          <h2 className="font-display text-2xl font-semibold tracking-tight mb-2">
            Previsibilidade operacional do Backlog até Done
          </h2>
          <div className="flex items-center gap-2 text-sm text-slate-200">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Identifique gargalos na coluna Blocked e meça o Lead Time real por entrega.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
