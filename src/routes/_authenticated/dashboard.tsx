import { createFileRoute, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRightLeft, ArrowUpRight, Printer } from "lucide-react";
import { contactListQuery, counselorBoardQuery, myStaffQuery, patientsOverviewQuery, staffListQuery } from "@/lib/queries";
import { canSeeClinical } from "@/lib/roles";
import { buildContactList, contactSummary, matchFilter, type ContactFilter } from "@/lib/contact-list";
import { ContactList, statusLabel } from "@/components/ContactList";
import { buildWorkSheetHtml } from "@/lib/work-sheet";
import { toast } from "sonner";
import { DailyCheckStatus } from "@/components/DailyCheck";
import { useAlertSettings } from "@/lib/alert-settings";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SplitPatientDetail } from "@/components/SplitPatientDetail";
import { TeamWorkload } from "@/components/TeamWorkload";
import { BulkHandoffDialog } from "@/components/BulkHandoffDialog";
import { selectableIds } from "@/lib/bulk-handoff";

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: zodValidator(z.object({ patient: fallback(z.string(), "").optional() })),
  head: () => ({
    meta: [
      { title: "대시보드 | 이탈방지턱" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "처방 환자별 이탈 위험 점수와 단계를 한눈에 확인합니다." },
      { property: "og:title", content: "대시보드 | 이탈방지턱" },
      { property: "og:description", content: "처방 환자별 이탈 위험 점수와 단계를 한눈에 확인합니다." },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(patientsOverviewQuery()),
  component: Dashboard,
});

type Tab = "today" | "all" | "mine";
const TAB_LABEL: Record<Tab, string> = { today: "오늘 연락", all: "전체", mine: "내 담당" };
const KPI: Array<{ id: ContactFilter; label: string; danger?: boolean }> = [
  { id: "new", label: "새로 나빠짐", danger: true },
  { id: "todo", label: "연락 전" },
  { id: "follow", label: "오늘 다시 연락" },
  { id: "unassigned", label: "담당 미지정", danger: true },
];

function Dashboard() {
  const { patient: patientId } = Route.useSearch();
  const navigate = Route.useNavigate();
  const selectPatient = (id?: string) => navigate({ search: (prev) => ({ ...prev, patient: id }), resetScroll: false });
  const { data: patients } = useSuspenseQuery(patientsOverviewQuery());
  const selectedId = patients.some((p) => p.id === patientId) ? patientId : undefined;
  const [retainedId, setRetainedId] = useState(selectedId);
  useEffect(() => {
    if (selectedId) {
      setRetainedId(selectedId);
      return;
    }
    const timer = window.setTimeout(() => setRetainedId(undefined), 300);
    return () => window.clearTimeout(timer);
  }, [selectedId]);
  const displayedId = selectedId ?? retainedId;
  const split = Boolean(selectedId);

  // 연락할 환자 기준 점수 (설정 → 업무, 이 브라우저에 저장)
  const { threshold } = useAlertSettings();
  const { data: me, isSuccess: meReady } = useQuery(myStaffQuery());
  const myId = me?.staff?.id ?? null;
  // 역할별: 의료진은 화면에서 계산, 상담원은 서버가 점수 없이 만든 목록 (SQL 009)
  const clinical = canSeeClinical(me?.staff);
  const { data: cl } = useQuery({ ...contactListQuery(), enabled: meReady && clinical });
  const board = useQuery({ ...counselorBoardQuery(threshold), enabled: meReady && Boolean(me?.staff) && !clinical });
  const { data: staff = [] } = useQuery(staffListQuery());
  const nameOf = (id: string | null) => (id === null ? "미지정" : (staff.find((s) => s.id === id)?.name ?? "알 수 없음"));

  const [tab, setTab] = useState<Tab>("today");
  const [kpi, setKpi] = useState<ContactFilter | null>(null);
  const ready = clinical ? Boolean(cl) : Boolean(board.data);
  const all = clinical ? (cl ? buildContactList({ patients, threshold, ...cl, includeAll: true }) : []) : (board.data ?? []);
  const byTab = { today: all.filter((r) => r.inToday), all, mine: all.filter((r) => r.contactId === myId) };
  const sum = contactSummary(all);
  const shown = byTab[tab].filter((r) => matchFilter(r, kpi));

  // 여러 명 넘기기: '내 담당' 탭에서만, 내가 연락 담당인 환자만 고른다 (의사·간호사·관리자 화면)
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const canPick = clinical && tab === "mine";
  const selectable = new Set(selectableIds(shown, myId));
  const pickedIds = shown.filter((r) => picked.has(r.patientId) && selectable.has(r.patientId)).map((r) => r.patientId);
  useEffect(() => {
    if (!canPick) {
      setPicking(false);
      setPicked(new Set());
    }
  }, [canPick]);
  const togglePick = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const allPicked = selectable.size > 0 && pickedIds.length === selectable.size;
  const patientName = (id: string) => all.find((r) => r.patientId === id)?.name ?? "환자";

  function printList() {
    const html = buildWorkSheetHtml({
      title: `${TAB_LABEL[tab]}${kpi ? ` · ${KPI.find((k) => k.id === kpi)?.label}` : ""}`,
      rows: shown.map((r) => ({
        patient: r.name,
        level: r.level,
        reason: r.reason,
        status: statusLabel(r),
        contact: nameOf(r.contactId),
        badges: [r.newWorseAt ? "새로 나빠짐" : "", r.followDue ? (r.followDue.overdueDays > 0 ? `다시 연락 ${r.followDue.overdueDays}일 지남` : "오늘 다시 연락") : ""].filter(Boolean),
      })),
    });
    const win = window.open("", "_blank", "width=900,height=1000");
    if (!win) {
      toast.error("새 창을 열지 못했습니다. 팝업 차단을 확인해 주세요.");
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    win.setTimeout(() => win.print(), 300);
  }

  return (
    <div className={cn("dashboard-split", displayedId && "has-detail")} data-open={split}>
      <div className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-2xl font-semibold">오늘 연락할 환자 {byTab.today.length}명</h1>
          {clinical && <DailyCheckStatus inline />}
        </div>

        {/* 요약 숫자: 누르면 그 환자만 걸러 보기 */}
        {/* 카드 4개 대신 칸을 나눈 한 줄 (gap-px + 테두리색 바탕으로 칸막이) */}
        <div className={cn("grid gap-px overflow-hidden rounded-xl border bg-border", split ? "grid-cols-2" : "grid-cols-2 md:grid-cols-4")}>
          {KPI.map((k) => {
            const n = sum[k.id];
            const on = kpi === k.id;
            return (
              <button
                key={k.id}
                type="button"
                onClick={() => setKpi(on ? null : k.id)}
                aria-pressed={on}
                className={cn(
                  "relative bg-card px-4 py-3 text-left transition-colors hover:bg-muted",
                  on && "bg-secondary hover:bg-secondary",
                )}
              >
                <span className="flex items-center gap-1 text-sm text-muted-foreground">
                  {k.id === "new" && <ArrowUpRight className="size-3.5" aria-hidden />}
                  {k.label}
                </span>
                <span className={cn("mt-0.5 block text-[1.75rem] font-semibold leading-tight tabular-nums", k.id === "unassigned" && n > 0 && "text-level-caution-ink")}>{n}</span>
                {on && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
              </button>
            );
          })}
        </div>

        <TeamWorkload myId={myId} />

        <section className="overflow-hidden rounded-xl border bg-card" aria-label="환자 목록">
          <div className="flex items-end justify-between gap-2 px-2 pt-2 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-end gap-x-1" role="tablist" aria-label="목록 범위">
              {(Object.keys(TAB_LABEL) as Tab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => setTab(t)}
                  className={cn(
                    "-mb-px whitespace-nowrap border-b-2 px-2.5 py-2.5 text-[0.95rem] font-medium transition-colors sm:px-3",
                    tab === t ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {TAB_LABEL[t]} <span className={cn("ml-0.5 tabular-nums", tab === t ? "text-primary" : "opacity-70")}>{byTab[t].length}</span>
                </button>
              ))}
              {kpi && (
                <Button variant="ghost" size="sm" onClick={() => setKpi(null)} className="mb-1.5 text-muted-foreground">
                  {KPI.find((k) => k.id === kpi)?.label}만 보는 중 · 해제
                </Button>
              )}
            </div>
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 pb-1.5">
              {canPick && !picking && selectable.size > 0 && (
                <Button variant="outline" size="sm" onClick={() => setPicking(true)}>
                  <ArrowRightLeft /> 여러 명 넘기기
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={printList} aria-label="목록 인쇄"><Printer /> <span className="hidden sm:inline">인쇄</span></Button>
            </div>
          </div>
          {picking && (
            <div className="flex flex-wrap items-center gap-2 border-t bg-secondary px-4 py-2.5 text-sm">
              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <input
                  type="checkbox"
                  className="size-5 accent-primary"
                  checked={allPicked}
                  onChange={() => setPicked(allPicked ? new Set() : new Set(selectable))}
                  aria-label="모두 선택"
                />
                모두 선택
              </label>
              <span className="tabular-nums text-muted-foreground">{pickedIds.length}명 선택됨</span>
              <span className="ml-auto flex gap-1.5">
                <Button variant="ghost" size="sm" onClick={() => { setPicking(false); setPicked(new Set()); }}>취소</Button>
                <Button size="sm" disabled={pickedIds.length === 0} onClick={() => setBulkOpen(true)}>
                  <ArrowRightLeft /> {pickedIds.length > 0 ? `${pickedIds.length}명 넘기기` : "넘기기"}
                </Button>
              </span>
            </div>
          )}
          {!split && (
            <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-4 border-y bg-muted/60 py-2 pl-6 pr-5 text-[0.8rem] font-medium text-muted-foreground md:grid">
              <span>환자 · 이유</span><span>단계 · 점수</span><span>상태</span><span>연락 담당</span>
            </div>
          )}
          {patients.length === 0 ? (
            <div className="space-y-1 border-t p-8 text-center">
              <p className="font-semibold">담당 환자가 없습니다.</p>
              <p className="text-muted-foreground">관리자에게 담당 환자 배정을 요청하세요. 배정되면 이 목록에 나타납니다.</p>
            </div>
          ) : !ready ? (
            board.isError ? (
              <p className="border-t px-5 py-6 text-sm text-muted-foreground" role="alert">목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
            ) : (
            <p className="border-t px-5 py-6 text-sm text-muted-foreground" role="status">불러오는 중…</p>
            )
          ) : (
            <div className="border-t md:border-t-0">
              <ContactList
                rows={shown}
                nameOf={nameOf}
                selectedId={selectedId}
                onSelect={(id) => selectPatient(id)}
                compact={split}
                picking={picking ? { picked, selectable, onToggle: togglePick } : undefined}
              />
            </div>
          )}
        </section>
        <p className="text-[0.8rem] text-muted-foreground">
          오늘 연락: 주의 이상이고 {threshold}점 이상, 새로 나빠졌거나 다시 연락할 날이 된 환자. 기준 점수는{" "}
          <Link to="/settings" search={{ section: "work" }} className="text-primary underline-offset-2 hover:underline">설정</Link>에서 바꿉니다.
        </p>
      </div>

      <BulkHandoffDialog
        open={bulkOpen}
        onOpenChange={setBulkOpen}
        patientIds={pickedIds}
        nameOf={patientName}
        staff={staff}
        myId={myId}
        onDone={() => {
          setPicking(false);
          setPicked(new Set());
        }}
      />
      {displayedId && <SplitPatientDetail patientId={displayedId} closing={!split} onClose={() => selectPatient()} />}
    </div>
  );
}
