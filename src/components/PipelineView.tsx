import { ChevronRight } from 'lucide-react';
import { api } from '../lib/api.ts';
import type { AdmissionStage, StudentRecord } from '../types.ts';
import { CHANNEL_LABELS, STAGE_LABELS, STAGE_ORDER } from '../types.ts';
import { formatRelative } from '../lib/format.ts';

interface PipelineViewProps {
  students: StudentRecord[];
  loading: boolean;
  onSelectStudent: (id: string) => void;
  onUpdated: (student: StudentRecord) => void;
  onNotice: (message: string, tone?: 'info' | 'warning' | 'error') => void;
}

export function PipelineView({ students, loading, onSelectStudent, onUpdated, onNotice }: PipelineViewProps) {
  const handleAdvanceStage = async (student: StudentRecord, nextStage: AdmissionStage) => {
    try {
      const res = await api.updateStage(student.id, nextStage);
      onUpdated(res.student);
      onNotice(`${student.fullName} moved to ${STAGE_LABELS[nextStage]}.`, 'info');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Unable to move stage.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {STAGE_ORDER.map((stage) => (
          <div key={stage} className="h-64 rounded-md border border-[#DCDAC6] bg-white animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCDAC6] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#172544]">Admission Pipeline</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track every student from first enquiry to confirmed admission. Advance stages directly or click to open full timeline.
          </p>
        </div>
        <div className="text-xs font-mono text-slate-500 tabular-nums">
          {students.filter((s) => s.stage !== 'deferred').length} active in funnel ·{' '}
          {students.filter((s) => s.stage === 'deferred').length} deferred
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[1080px] grid-cols-6 gap-3">
          {STAGE_ORDER.map((stage, stageIdx) => {
            const colStudents = students.filter((s) => s.stage === stage);
            const nextStage = STAGE_ORDER[stageIdx + 1];
            const stageHeaderStyle: Record<AdmissionStage, string> = {
              enquiry: 'bg-[#E5F6FA] text-[#172544] border-[#B8E6F2]',
              contacted: 'bg-[#83D7EA]/55 text-[#172544] border-[#6BC8DD]',
              campus_visit: 'bg-[#83D7EA] text-[#14304C] border-[#5EBDD4]',
              application: 'bg-[#4688BD]/25 text-[#172544] border-[#4688BD]/40',
              offer_issued: 'bg-[#4688BD] text-white border-[#3B78AA]',
              admitted: 'bg-[#304B8E] text-white border-[#243A70]',
              deferred: 'bg-[#F0EFE0] text-slate-600 border-[#DCDAC6]',
            };

            return (
              <div key={stage} className="flex flex-col rounded-md border border-[#DCDAC6] bg-[#F0EFE0]/55">
                <div
                  className={`flex items-center justify-between border-b px-3 py-2.5 rounded-t-md ${stageHeaderStyle[stage]}`}
                >
                  <span className="text-xs font-semibold">{STAGE_LABELS[stage]}</span>
                  <span className="font-mono text-xs font-semibold tabular-nums opacity-90">{colStudents.length}</span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-2">
                  {colStudents.length === 0 ? (
                    <div className="rounded border border-dashed border-[#C9C6B1] px-3 py-6 text-center text-xs text-slate-400">
                      No students
                    </div>
                  ) : (
                    colStudents.map((stu) => {
                      const verifiedDocs = stu.documents.filter((d) => d.verified).length;
                      return (
                        <article
                          key={stu.id}
                          onClick={() => onSelectStudent(stu.id)}
                          className="cursor-pointer rounded-md border border-[#DCDAC6] bg-white p-3 transition-colors hover:border-[#304B8E]"
                        >
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-mono tabular-nums">{stu.studentCode.slice(-4)}</span>
                            <span>{CHANNEL_LABELS[stu.sourceChannel]}</span>
                          </div>
                          <h3 className="mt-1 text-sm font-semibold text-[#172544] leading-snug">{stu.fullName}</h3>
                          <p className="mt-0.5 text-xs text-slate-600 line-clamp-1">{stu.program}</p>

                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                            <span className="truncate">{stu.assignedCounsellorName}</span>
                            <span className="font-mono tabular-nums shrink-0">
                              {verifiedDocs}/{stu.documents.length} docs
                            </span>
                          </div>

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {formatRelative(stu.lastActivityAt)}
                            </span>
                            {nextStage && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleAdvanceStage(stu, nextStage);
                                }}
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#304B8E] hover:underline whitespace-nowrap shrink-0"
                              >
                                Move next
                                <ChevronRight className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
