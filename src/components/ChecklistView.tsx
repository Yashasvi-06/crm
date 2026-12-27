import { useMemo, useState } from 'react';
import { IMPROVEMENT_CHECKLIST, type ChecklistPriority, type ChecklistStatus } from '../data/checklist.ts';

export function ChecklistView() {
  const [statusFilter, setStatusFilter] = useState<'all' | ChecklistStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | ChecklistPriority>('all');

  const counts = useMemo(() => {
    const done = IMPROVEMENT_CHECKLIST.filter((i) => i.status === 'done').length;
    const partial = IMPROVEMENT_CHECKLIST.filter((i) => i.status === 'partial').length;
    const notDone = IMPROVEMENT_CHECKLIST.filter((i) => i.status === 'not_done').length;
    const p0Done = IMPROVEMENT_CHECKLIST.filter((i) => i.priority === 'P0' && i.status === 'done').length;
    const p0Total = IMPROVEMENT_CHECKLIST.filter((i) => i.priority === 'P0').length;
    return { done, partial, notDone, total: IMPROVEMENT_CHECKLIST.length, p0Done, p0Total };
  }, []);

  const filtered = useMemo(() => {
    return IMPROVEMENT_CHECKLIST.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && item.priority !== priorityFilter) return false;
      return true;
    });
  }, [statusFilter, priorityFilter]);

  const categories = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const item of filtered) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DCDAC6] pb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">58-Item Improvement Checklist</h1>
        <p className="mt-1 text-sm text-slate-600">
          Honest tracking of every limitation identified across Security, Omnichannel, Infrastructure, Workflow, UI,
          Analytics, and Submission readiness.
        </p>
      </div>

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Done (Verified in Code)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-emerald-700 tabular-nums">{counts.done}</p>
          <p className="mt-1 text-xs text-slate-500">of {counts.total} total items</p>
        </div>
        <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Partial (Needs Config/QA)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-amber-700 tabular-nums">{counts.partial}</p>
          <p className="mt-1 text-xs text-slate-500">Code ready, external step left</p>
        </div>
        <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">Not Done (Pending)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#172544] tabular-nums">{counts.notDone}</p>
          <p className="mt-1 text-xs text-slate-500">Requires vendor/infra/video</p>
        </div>
        <div className="rounded-md border border-[#DCDAC6] bg-white px-5 py-4">
          <p className="text-xs font-medium text-slate-500">P0 Progress (55 Marks)</p>
          <p className="mt-2 font-mono text-3xl font-semibold text-[#304B8E] tabular-nums">
            {counts.p0Done} / {counts.p0Total}
          </p>
          <p className="mt-1 text-xs text-slate-500">Core security & gateway items</p>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-md bg-[#F0EFE0] p-1">
          {(
            [
              { id: 'all', label: `All (${counts.total})` },
              { id: 'done', label: `Done (${counts.done})` },
              { id: 'partial', label: `Partial (${counts.partial})` },
              { id: 'not_done', label: `Not Done (${counts.notDone})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-md bg-[#F0EFE0] p-1">
          {(['all', 'P0', 'P1', 'P2'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriorityFilter(p)}
              className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                priorityFilter === p ? 'bg-white text-[#172544] shadow-sm' : 'text-slate-600 hover:text-[#172544]'
              }`}
            >
              {p === 'all' ? 'All Priorities' : p}
            </button>
          ))}
        </div>
      </div>

      {/* Grouped Checklist Tables */}
      <div className="space-y-5">
        {categories.map(([category, items]) => (
          <section key={category} className="overflow-hidden rounded-md border border-[#DCDAC6] bg-white">
            <div className="flex items-center justify-between border-b border-[#DCDAC6] bg-[#F7F6EE] px-5 py-3">
              <h2 className="text-sm font-semibold text-[#172544]">{category}</h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">{items.length} items</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DCDAC6] text-slate-500">
                  <tr>
                    <th className="w-12 px-5 py-2.5 font-medium">#</th>
                    <th className="w-16 px-3 py-2.5 font-medium">Priority</th>
                    <th className="w-24 px-3 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Item</th>
                    <th className="px-5 py-2.5 font-medium">Evidence / Next Step</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E7D8] align-top">
                  {items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-5 py-3 font-mono text-slate-400 tabular-nums">{item.id}</td>
                      <td className="px-3 py-3 font-mono font-medium text-slate-700">{item.priority}</td>
                      <td className="px-3 py-3 font-semibold whitespace-nowrap">
                        <span
                          className={
                            item.status === 'done'
                              ? 'text-emerald-700'
                              : item.status === 'partial'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {item.status === 'done' ? 'Done' : item.status === 'partial' ? 'Partial' : 'Not Done'}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-medium text-[#172544] min-w-[200px]">{item.title}</td>
                      <td className="px-5 py-3 text-slate-600 leading-relaxed">{item.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
