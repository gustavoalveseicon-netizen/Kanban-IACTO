import { useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle2,
  Clock,
  Layers,
  Plus,
  TrendingUp,
} from 'lucide-react';
import { ProjectDoc, StageEventDoc, TaskDoc } from '../types/kanban';
import {
  buildDailyFlowSeries,
  computeAssigneeBreakdown,
  computeBottleneckBreakdown,
  computeProductivitySummary,
  DailySeriesPoint,
} from '../lib/analytics';

interface ProductivityDashboardProps {
  project: ProjectDoc;
  tasks: TaskDoc[];
  events: StageEventDoc[];
  onOpenNewTask: () => void;
}

export function ProductivityDashboard({
  project,
  tasks,
  events,
  onOpenNewTask,
}: ProductivityDashboardProps) {
  const [timeframe, setTimeframe] = useState<7 | 14 | 30>(14);
  const [hoveredCfdIdx, setHoveredCfdIdx] = useState<number | null>(null);
  const [hoveredBurnIdx, setHoveredBurnIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const summary = useMemo(() => computeProductivitySummary(tasks, events), [tasks, events]);
  const series = useMemo(
    () => buildDailyFlowSeries(tasks, events, timeframe),
    [tasks, events, timeframe]
  );
  const bottlenecks = useMemo(
    () => computeBottleneckBreakdown(tasks, project),
    [tasks, project]
  );
  const assignees = useMemo(() => computeAssigneeBreakdown(tasks), [tasks]);

  if (summary.totalTasks === 0) {
    return (
      <div className="p-8 max-w-3xl mx-auto my-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-center">
        <Activity className="w-10 h-10 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white mb-2">
          Sem entregas para análise de produtividade
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mb-6">
          Adicione entregas ao quadro Kanban para acompanhar em tempo real o Diagrama de Fluxo Cumulativo, Burndown e Lead Time do projeto.
        </p>
        <button
          type="button"
          onClick={onOpenNewTask}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Criar Primeira Entrega
        </button>
      </div>
    );
  }

  const scopeCompletionPct =
    summary.totalPoints > 0 ? Math.round((summary.donePoints / summary.totalPoints) * 100) : 0;

  return (
    <div className="p-6 max-w-[1440px] mx-auto space-y-6">
      {/* Header + Timeframe Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Produtividade e Fluxo em Tempo Real
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Atualização instantânea a cada movimentação de card ou apontamento em {project.name}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {([7, 14, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setTimeframe(days)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                timeframe === days
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {days} dias
            </button>
          ))}
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Vazão Semanal (7d)</span>
            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.weeklyThroughputCount} entregas
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.weeklyThroughputPoints} pts homologados
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Lead Time Médio</span>
            <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.avgLeadTimeDays > 0 ? `${summary.avgLeadTimeDays} d` : '—'}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Cycle Time est.: {summary.avgCycleTimeDays > 0 ? `${summary.avgCycleTimeDays} d` : '—'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Eficiência de Fluxo</span>
            <AlertOctagon
              className={`w-4 h-4 ${
                summary.blockedTasks > 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {summary.flowEfficiencyPct}%
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.blockedTasks} bloqueadas · {summary.overdueTasks} atrasadas
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>Conclusão do Escopo</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {scopeCompletionPct}%
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {summary.donePoints}/{summary.totalPoints} pts · {summary.doneTasks}/{summary.totalTasks} itens
          </p>
        </div>
      </div>

      {/* Primary Charts Row: CFD + Burndown */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <CumulativeFlowChart
          series={series}
          hoveredIdx={hoveredCfdIdx}
          onHoverIdx={setHoveredCfdIdx}
        />
        <BurndownChart
          series={series}
          hoveredIdx={hoveredBurnIdx}
          onHoverIdx={setHoveredBurnIdx}
        />
      </div>

      {/* Secondary Row: Daily Throughput + Stage Bottlenecks & Assignee Load */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-1">
          <DailyThroughputChart
            series={series}
            hoveredIdx={hoveredBarIdx}
            onHoverIdx={setHoveredBarIdx}
          />
        </div>

        {/* Stage Bottleneck & WIP Utilization */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                  Distribuição e Gargalos por Estágio
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Comparativo de volume atual vs limite WIP
                </p>
              </div>
              <Layers className="w-4 h-4 text-slate-400" />
            </div>

            <div className="space-y-3.5">
              {bottlenecks.map((stage) => {
                const barWidth = Math.max(4, stage.sharePct);
                return (
                  <div key={stage.status}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        {stage.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {stage.count}
                        {stage.wipLimit > 0 ? ` / ${stage.wipLimit} WIP` : ' itens'} · {stage.points} pts
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          stage.overWip
                            ? 'bg-amber-500'
                            : stage.status === 'blocked'
                            ? 'bg-red-600'
                            : stage.status === 'done'
                            ? 'bg-emerald-600'
                            : 'bg-blue-600'
                        }`}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            <span>Horas apontadas: {summary.totalLoggedHours}h</span>
            <span>Estimadas: {summary.totalEstimatedHours}h</span>
          </div>
        </div>

        {/* Assignee Workload Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Produtividade por Responsável
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribuição de entregas, bloqueios e pontos concluídos
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 text-left font-medium">Responsável</th>
                  <th className="py-2 text-right font-medium">Ativas</th>
                  <th className="py-2 text-right font-medium">Done</th>
                  <th className="py-2 text-right font-medium">Pts</th>
                  <th className="py-2 text-right font-medium">Horas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {assignees.map((a) => (
                  <tr key={a.name} className="h-9">
                    <td className="py-1.5 pr-2 font-medium text-slate-800 dark:text-slate-200 truncate max-w-[130px]">
                      {a.name}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {a.active}
                      {a.blocked > 0 && (
                        <span className="text-red-600 dark:text-red-400 ml-1">({a.blocked} blq)</span>
                      )}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
                      {a.done}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {a.pointsDone}/{a.pointsTotal}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {a.loggedHours}h
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * Interactive SVG Chart 1: Cumulative Flow Diagram (CFD)
 * ========================================================================== */
function CumulativeFlowChart({
  series,
  hoveredIdx,
  onHoverIdx,
}: {
  series: DailySeriesPoint[];
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const width = 620;
  const height = 240;
  const padL = 36;
  const padR = 16;
  const padT = 14;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const layers: {
    key: keyof DailySeriesPoint;
    label: string;
    fill: string;
    stroke: string;
  }[] = [
    { key: 'done', label: 'Done', fill: 'rgba(22, 163, 74, 0.48)', stroke: '#16A34A' },
    { key: 'inReview', label: 'In-review', fill: 'rgba(245, 158, 11, 0.45)', stroke: '#D97706' },
    { key: 'blocked', label: 'Blocked', fill: 'rgba(220, 38, 38, 0.45)', stroke: '#DC2626' },
    { key: 'inProgress', label: 'In-progress', fill: 'rgba(37, 99, 235, 0.42)', stroke: '#2563EB' },
    { key: 'ready', label: 'Ready', fill: 'rgba(14, 165, 233, 0.35)', stroke: '#0284C7' },
    { key: 'backlog', label: 'Backlog', fill: 'rgba(148, 163, 184, 0.35)', stroke: '#64748B' },
  ];

  const maxTotal = Math.max(
    1,
    ...series.map(
      (pt) => pt.done + pt.inReview + pt.blocked + pt.inProgress + pt.ready + pt.backlog
    )
  );

  const getX = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / (series.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxTotal) * plotH;

  // Build stacked cumulative heights
  const stackedAreas = layers.map((layer, layerIdx) => {
    const topPoints: string[] = [];
    const bottomPoints: string[] = [];

    series.forEach((pt, idx) => {
      let bottomSum = 0;
      for (let i = 0; i < layerIdx; i++) {
        bottomSum += Number(pt[layers[i].key]);
      }
      const topSum = bottomSum + Number(pt[layer.key]);
      const x = getX(idx).toFixed(1);
      topPoints.push(`${x},${getY(topSum).toFixed(1)}`);
      bottomPoints.unshift(`${x},${getY(bottomSum).toFixed(1)}`);
    });

    const pathData = `M ${topPoints.join(' L ')} L ${bottomPoints.join(' L ')} Z`;
    const topLine = `M ${topPoints.join(' L ')}`;
    return { ...layer, pathData, topLine };
  });

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : series[series.length - 1];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Diagrama de Fluxo Cumulativo (CFD)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Evolução diária de volume por coluna Kanban
          </p>
        </div>

        {activePoint && (
          <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right">
            <span className="font-semibold text-slate-900 dark:text-white">{activePoint.label}</span>
            {' · '}Done {activePoint.done} · Rev {activePoint.inReview} · Prog {activePoint.inProgress} · Blq {activePoint.blocked}
          </div>
        )}
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const val = Math.round(maxTotal * ratio);
            const y = getY(val);
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {stackedAreas.map((area) => (
            <g key={area.key}>
              <path d={area.pathData} fill={area.fill} />
              <path d={area.topLine} fill="none" stroke={area.stroke} strokeWidth={1.5} />
            </g>
          ))}

          {/* X-axis labels */}
          {series.map((pt, idx) => {
            const step = series.length > 14 ? 4 : series.length > 7 ? 2 : 1;
            if (idx % step !== 0 && idx !== series.length - 1) return null;
            return (
              <text
                key={pt.date}
                x={getX(idx)}
                y={height - 6}
                textAnchor="middle"
                className="fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {pt.label}
              </text>
            );
          })}

          {/* Hover vertical line & interactive hit targets */}
          {hoveredIdx !== null && (
            <line
              x1={getX(hoveredIdx)}
              y1={padT}
              x2={getX(hoveredIdx)}
              y2={padT + plotH}
              stroke="currentColor"
              className="text-slate-900 dark:text-white opacity-40"
              strokeWidth={1}
            />
          )}

          {series.map((pt, idx) => {
            const sliceW = plotW / Math.max(1, series.length - 1);
            return (
              <rect
                key={pt.date}
                x={Math.max(padL, getX(idx) - sliceW / 2)}
                y={padT}
                width={sliceW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => onHoverIdx(idx)}
                onMouseLeave={() => onHoverIdx(null)}
              />
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400">
        {layers.map((l) => (
          <span key={l.key} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs" style={{ backgroundColor: l.stroke }} />
            <span>{l.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
 * Interactive SVG Chart 2: Story Points Burndown
 * ========================================================================== */
function BurndownChart({
  series,
  hoveredIdx,
  onHoverIdx,
}: {
  series: DailySeriesPoint[];
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const width = 620;
  const height = 240;
  const padL = 36;
  const padR = 16;
  const padT = 14;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPts = Math.max(
    1,
    ...series.map((pt) => Math.max(pt.remainingPoints, pt.idealRemainingPoints))
  );

  const getX = (idx: number) =>
    series.length <= 1 ? padL : padL + (idx / (series.length - 1)) * plotW;
  const getY = (val: number) => padT + plotH - (val / maxPts) * plotH;

  const idealPath = series
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)},${getY(pt.idealRemainingPoints).toFixed(1)}`)
    .join(' ');

  const actualLinePath = series
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${getX(idx).toFixed(1)},${getY(pt.remainingPoints).toFixed(1)}`)
    .join(' ');

  const actualAreaPath = `${actualLinePath} L ${getX(series.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L ${getX(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : series[series.length - 1];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Burndown de Story Points
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Esforço restante real versus trajetória ideal do ciclo
          </p>
        </div>

        {activePoint && (
          <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 text-right">
            <span className="font-semibold text-slate-900 dark:text-white">{activePoint.label}</span>
            {' · '}Real: {activePoint.remainingPoints} pts · Ideal: {activePoint.idealRemainingPoints} pts
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
        {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
          const val = Math.round(maxPts * ratio);
          const y = getY(val);
          return (
            <g key={ratio}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="currentColor"
                className="text-slate-200 dark:text-slate-800"
                strokeDasharray="3 3"
              />
              <text
                x={padL - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono tabular-nums"
              >
                {val}
              </text>
            </g>
          );
        })}

        <path d={actualAreaPath} fill="rgba(37, 99, 235, 0.12)" />
        <path
          d={idealPath}
          fill="none"
          stroke="#94A3B8"
          strokeWidth={1.75}
          strokeDasharray="5 4"
        />
        <path d={actualLinePath} fill="none" stroke="#2563EB" strokeWidth={2.25} />

        {series.map((pt, idx) => (
          <circle
            key={pt.date}
            cx={getX(idx)}
            cy={getY(pt.remainingPoints)}
            r={hoveredIdx === idx ? 4.5 : 2.5}
            fill="#2563EB"
          />
        ))}

        {series.map((pt, idx) => {
          const step = series.length > 14 ? 4 : series.length > 7 ? 2 : 1;
          if (idx % step !== 0 && idx !== series.length - 1) return null;
          return (
            <text
              key={pt.date}
              x={getX(idx)}
              y={height - 6}
              textAnchor="middle"
              className="fill-slate-400 text-[10px] font-mono tabular-nums"
            >
              {pt.label}
            </text>
          );
        })}

        {series.map((pt, idx) => {
          const sliceW = plotW / Math.max(1, series.length - 1);
          return (
            <rect
              key={pt.date}
              x={Math.max(padL, getX(idx) - sliceW / 2)}
              y={padT}
              width={sliceW}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => onHoverIdx(idx)}
              onMouseLeave={() => onHoverIdx(null)}
            />
          );
        })}
      </svg>

      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-blue-600" />
          <span>Pontos Restantes (Real)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-0.5 border-t-2 border-dashed border-slate-400" />
          <span>Ritmo Ideal</span>
        </span>
      </div>
    </div>
  );
}

/* ============================================================================
 * Interactive SVG Chart 3: Daily Throughput Bars
 * ========================================================================== */
function DailyThroughputChart({
  series,
  hoveredIdx,
  onHoverIdx,
}: {
  series: DailySeriesPoint[];
  hoveredIdx: number | null;
  onHoverIdx: (idx: number | null) => void;
}) {
  const width = 400;
  const height = 220;
  const padL = 28;
  const padR = 10;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxCount = Math.max(
    2,
    ...series.map((pt) => Math.max(pt.completedToday, pt.createdToday))
  );

  const groupW = plotW / series.length;
  const barW = Math.max(3, Math.min(12, groupW * 0.34));
  const activePoint = hoveredIdx !== null ? series[hoveredIdx] : series[series.length - 1];

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 h-full flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Vazão Diária (Throughput)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Concluídas vs novas entradas
            </p>
          </div>
          {activePoint && (
            <span className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
              {activePoint.label}: {activePoint.completedToday} Done ({activePoint.completedPointsToday} pts)
            </span>
          )}
        </div>

        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          {[0, 0.5, 1].map((ratio) => {
            const val = Math.round(maxCount * ratio);
            const y = padT + plotH - ratio * plotH;
            return (
              <g key={ratio}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono tabular-nums"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {series.map((pt, idx) => {
            const cx = padL + idx * groupW + groupW / 2;
            const doneH = (pt.completedToday / maxCount) * plotH;
            const newH = (pt.createdToday / maxCount) * plotH;

            return (
              <g
                key={pt.date}
                onMouseEnter={() => onHoverIdx(idx)}
                onMouseLeave={() => onHoverIdx(null)}
              >
                <rect
                  x={cx - barW - 1}
                  y={padT + plotH - newH}
                  width={barW}
                  height={Math.max(1, newH)}
                  rx={2}
                  className="fill-slate-300 dark:fill-slate-700"
                />
                <rect
                  x={cx + 1}
                  y={padT + plotH - doneH}
                  width={barW}
                  height={Math.max(1, doneH)}
                  rx={2}
                  className="fill-emerald-600 dark:fill-emerald-500"
                />
                {(idx % Math.max(1, Math.floor(series.length / 5)) === 0 ||
                  idx === series.length - 1) && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    className="fill-slate-400 text-[9px] font-mono tabular-nums"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
          <span>Concluídas (Done)</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-700" />
          <span>Criadas no ciclo</span>
        </span>
      </div>
    </div>
  );
}
