import { describe, expect, it } from "vitest";
import { computeRisk, progressSummary, riskHistory, RISK_CONFIG, shouldAlert, summaryEvidence } from "./risk";

const patient = {
  prescription_start_date: "2026-01-01",
  prescription_weeks: 4,
  weekly_target_days: 5,
  session_target_minutes: 30,
};
const log = (day: number, minutes = 30, accuracy?: number) => ({
  session_start: new Date(2026, 0, 1 + day, 18).toISOString(),
  play_minutes: minutes,
  accuracy,
});
const asOf = new Date(2026, 0, 21, 23); // day 20
const days = (n: number) => Array.from({ length: n }, (_, d) => d);

describe("risk levels", () => {
  it("주 5일 30분 사용은 정상이고 원인이 없다", () => {
    const logs = days(21).filter((d) => d % 7 < 5).map((d) => log(d));
    const r = computeRisk(patient, logs, asOf);
    expect(r.level).toBe("정상");
    expect(r.cause).toBeNull();
  });

  it("접속이 줄어 회차가 지연되면 주의", () => {
    const logs = [...days(14).filter((d) => d % 7 < 5).map((d) => log(d)), log(16), log(19)];
    const r = computeRisk(patient, logs, asOf);
    expect(r.level).toBe("주의");
  });

  it("4일 연속 미접속은 이탈 위험이고 원인은 단순 미접속", () => {
    const logs = days(17).filter((d) => d % 7 < 5).map((d) => log(d));
    const r = computeRisk(patient, logs, asOf);
    expect(r.metrics.currentGap).toBe(4);
    expect(r.level).toBe("이탈 위험");
    expect(r.cause).toBe("단순 미접속");
  });

  it("처방 기간 중 7일 연속 미접속은 치료이탈", () => {
    const logs = [log(0), log(1), log(2), log(10)];
    expect(computeRisk(patient, logs, asOf).level).toBe("치료이탈");
  });

  it("처방이 끝난 뒤에는 미접속이 쌓이지 않는다 (끝까지 마친 환자는 치료이탈이 아님)", () => {
    const logs = days(28).filter((d) => d % 7 < 5).map((d) => log(d));
    const after = new Date(2026, 1, 20, 23); // 처방 끝(1/28) 3주 뒤
    const r = computeRisk(patient, logs, after);
    expect(r.level).not.toBe("치료이탈");
    expect(r).toEqual(computeRisk(patient, logs, new Date(2026, 0, 28, 23)));
  });

  it("처방 기간 안에 7일 넘게 빠졌다면 끝난 뒤에도 치료이탈로 남는다", () => {
    const logs = days(18).map((d) => log(d));
    expect(computeRisk(patient, logs, new Date(2026, 1, 20, 23)).level).toBe("치료이탈");
  });

  it("점수 추이는 처방 마지막 날까지만 그린다", () => {
    const h = riskHistory(patient, [log(0)], new Date(2026, 1, 20, 23));
    expect(h).toHaveLength(28);
    expect(h.at(-1)?.date).toBe("01-28");
  });

  it("다시 접속하면 치료이탈에서 내려간다", () => {
    const logs = [log(0), log(1), log(2), log(10), log(20)];
    const r = computeRisk(patient, logs, asOf);
    expect(r.metrics.currentGap).toBe(0);
    expect(r.level).not.toBe("치료이탈");
  });

  it("점수는 단계 구간 안에 있다", () => {
    const r = computeRisk(patient, [log(0)], asOf);
    const [lo, hi] = RISK_CONFIG.bands[r.level];
    expect(r.score).toBeGreaterThanOrEqual(lo);
    expect(r.score).toBeLessThanOrEqual(hi);
  });
});

describe("점수식과 원인", () => {
  it("미접속 2일 + 회차 1회 지연 + 정확도 12%p 하락 + 짧은 세션 = 64점", () => {
    const early = [0, 1, 2, 3, 4, 7, 8, 9, 10].map((d) => log(d, 30, 90));
    const late = [11, 14, 15, 16, 18].map((d) => log(d, 15, 78));
    const r = computeRisk(patient, [...early, ...late], asOf);
    expect(r.breakdown.map((b) => b.points)).toEqual([28, 8, 18, 10, 0]); // 마지막 = 부딪힘 증가(게임 기록 없음)
    expect(r.rawScore).toBe(64);
    expect(r.score).toBe(64);
    expect(r.level).toBe("이탈 위험");
    expect(r.cause).toBe("난이도 과다");
  });

  it("정확도는 높은데 세션이 짧으면 난이도 낮음", () => {
    const logs = [
      ...[0, 1, 2, 3, 4, 7, 8, 9].map((d) => log(d, 30, 90)),
      ...[14, 16, 18].map((d) => log(d, 12, 90)),
    ];
    const r = computeRisk(patient, logs, asOf);
    expect(r.metrics.shortSession).toBe(true);
    expect(r.cause).toBe("난이도 낮음");
  });
});

describe("alerts", () => {
  it("이탈 위험으로 올라가면 알림", () => {
    expect(shouldAlert({ score: 40, level: "주의" }, { score: 56, level: "이탈 위험" })).toBe(true);
  });
  it("같은 단계에서 15점 이상 오르면 알림", () => {
    expect(shouldAlert({ score: 30, level: "주의" }, { score: 45, level: "주의" })).toBe(true);
  });
  it("14점 상승은 알림 없음", () => {
    expect(shouldAlert({ score: 30, level: "주의" }, { score: 44, level: "주의" })).toBe(false);
  });
  it("이미 이탈 위험이면 소폭 상승에 알림 없음", () => {
    expect(shouldAlert({ score: 60, level: "이탈 위험" }, { score: 65, level: "이탈 위험" })).toBe(false);
  });
});

describe("미접속 처리", () => {
  it("0분 기록은 접속으로 세지 않는다", () => {
    const logs = days(21).filter((d) => d % 7 < 5).map((d) => log(d));
    const r = computeRisk(patient, [...logs, log(24, 0)], new Date(2026, 0, 25, 23));
    expect(r.metrics.currentGap).toBe(6);
    expect(r.level).toBe("이탈 위험");
  });
});
describe("점수 구성", () => {
  const sum = (r: ReturnType<typeof computeRisk>) => r.breakdown.reduce((a, b) => a + b.points, 0) + (r.adjustment?.points ?? 0);

  it("여러 상황에서 항목 합계 + 단계 보정 = 화면 점수", () => {
    const cases = [
      days(21).filter((d) => d % 7 < 5).map((d) => log(d)),
      [...days(14).filter((d) => d % 7 < 5).map((d) => log(d)), log(16), log(19)],
      days(17).filter((d) => d % 7 < 5).map((d) => log(d)),
      days(10).map((d) => log(d, 15, 90 - d * 3)),
      [log(0), log(1)],
      [],
    ];
    for (const logs of cases) {
      const r = computeRisk(patient, logs, asOf);
      expect(sum(r)).toBe(r.score);
    }
  });

  it("치료이탈은 합계가 80점보다 낮으면 보정으로 올려 표시한다", () => {
    const logs = days(10).filter((d) => d % 7 < 5).map((d) => log(d));
    const r = computeRisk(patient, logs, new Date(2026, 0, 18, 23));
    expect(r.level).toBe("치료이탈");
    expect(sum(r)).toBe(r.score);
    if (r.rawScore < RISK_CONFIG.bands["치료이탈"][0]) expect(r.adjustment?.points).toBeGreaterThan(0);
  });

  it("보정이 없으면 adjustment는 null", () => {
    const r = computeRisk(patient, days(21).filter((d) => d % 7 < 5).map((d) => log(d)), asOf);
    expect(r.adjustment).toBeNull();
    expect(r.rawScore).toBe(r.score);
  });

  it("규칙 기반 요약 문장은 근거 수치의 구절로만 만들어진다", () => {
    const r = computeRisk(patient, days(17).filter((d) => d % 7 < 5).map((d) => log(d)), asOf);
    const summary = progressSummary(r);
    for (const e of summaryEvidence(r)) expect(summary).toContain(e.phrase);
  });
});

describe("게임 부딪힘·코인 (2026-11-17)", () => {
  const patient = { prescription_start_date: "2026-11-01", prescription_weeks: 4, weekly_target_days: 5, session_target_minutes: 30 };
  const asOf = new Date(2026, 10, 10, 23);
  const game = (day: number, crashes: number, coins = 10) => ({
    session_start: new Date(2026, 10, day, 17).toISOString(),
    play_minutes: 30,
    accuracy: 80,
    reaction_ms: 600,
    crashes,
    coins,
  });
  it("처음 5판보다 최근 5판 평균 부딪힘이 2회 늘면 10점", () => {
    const logs = [1, 2, 3, 4, 5].map((d) => game(d, 1)).concat([6, 7, 8, 9, 10].map((d) => game(d, 3)));
    const r = computeRisk(patient, logs, asOf);
    const item = r.breakdown.find((b) => b.key === "crashes")!;
    expect(item.points).toBe(10);
    expect(r.metrics.crashRise).toBe(2);
    expect(r.reasons.some((t) => t.includes("부딪힘 2.0회"))).toBe(true);
  });
  it("아무리 늘어도 최대 20점", () => {
    const logs = [1, 2, 3, 4, 5].map((d) => game(d, 0)).concat([6, 7, 8, 9, 10].map((d) => game(d, 30)));
    expect(computeRisk(patient, logs, asOf).breakdown.find((b) => b.key === "crashes")!.points).toBe(20);
  });
  it("줄었거나 기록이 4판 미만이면 0점", () => {
    const fewer = [1, 2, 3, 4, 5].map((d) => game(d, 4)).concat([6, 7, 8, 9, 10].map((d) => game(d, 1)));
    expect(computeRisk(patient, fewer, asOf).breakdown.find((b) => b.key === "crashes")!.points).toBe(0);
    expect(computeRisk(patient, [game(1, 0), game(2, 0), game(3, 9)], asOf).breakdown.find((b) => b.key === "crashes")!.points).toBe(0);
  });
  it("코인은 줄어도 점수에 넣지 않고 이유에만 표시", () => {
    const logs = [1, 2, 3, 4, 5].map((d) => game(d, 1, 20)).concat([6, 7, 8, 9, 10].map((d) => game(d, 1, 10)));
    const r = computeRisk(patient, logs, asOf);
    expect(r.breakdown.find((b) => b.key === "crashes")!.points).toBe(0);
    expect(r.metrics.coinChange).toBeCloseTo(-0.5);
    expect(r.reasons.some((t) => t.includes("코인 50% 감소"))).toBe(true);
  });
});

