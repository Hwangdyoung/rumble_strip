/** 로그인·계정 활성화 화면 왼쪽(모바일은 위)의 서비스 소개. 두 화면이 같은 모양을 쓴다. */
export function AuthAside() {
  // 서비스가 하는 일을 옆에 둔다 (가운데 카드 하나만 있던 흔한 로그인 화면 대신)
  return (
    <aside className="relative flex flex-col justify-between gap-10 overflow-hidden bg-primary px-6 pb-8 pt-24 text-white dark:bg-secondary dark:text-secondary-foreground sm:px-10 lg:min-h-screen lg:px-14 lg:pb-12 lg:pt-28">
      <div className="max-w-md">
        <p className="flex items-center gap-2.5 text-lg font-semibold">
          <span className="grid size-9 place-items-center rounded-lg bg-white/15 dark:bg-white/10">
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M3 17h4c2 0 3-7 5-7s3 7 5 7h4" />
            </svg>
          </span>
          이탈방지턱
        </p>
        <h1 className="mt-10 text-[1.9rem] font-semibold leading-snug tracking-tight sm:text-4xl sm:leading-snug">
          치료가 멈추기 전에
          <br />
          먼저 알려 드립니다
        </h1>
        <p className="mt-4 text-[1.05rem] leading-relaxed opacity-85">
          스타러커스 처방 환자의 플레이 기록으로 이탈 위험을 매일 점검하고, 오늘 연락할 환자를 정리합니다.
        </p>
        {/* 방지턱 띠: 이름에서 온 모양. 끊어진 막대가 점점 짙어진다 */}
        <div aria-hidden className="mt-10 flex items-end gap-1.5">
          {[0.18, 0.18, 0.25, 0.25, 0.35, 0.45, 0.6, 0.8, 1, 1].map((o, i) => (
            <span key={i} className="h-2 w-7 rounded-[2px] bg-current" style={{ opacity: o }} />
          ))}
        </div>
      </div>
      <p className="hidden max-w-md text-sm leading-relaxed opacity-75 lg:block">
        AI는 진단·처방을 바꾸지 않으며, 연락 우선순위 판단을 돕는 보조 도구입니다.
      </p>
    </aside>
  );
}
