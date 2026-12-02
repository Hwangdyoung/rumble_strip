/**
 * CSV 만들기: 쉼표·따옴표·줄바꿈이 든 칸은 따옴표로 감싼다. 엑셀이 한글을 읽도록 맨 앞에 BOM을 붙인다.
 * 글자 칸이 = + - @ 로 시작하면 앞에 '를 붙인다: 엑셀이 수식으로 실행하지 않게(게임 별명·메모는 누구나 입력할 수 있음).
 */
export function toCsv(header: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (v: string | number | null | undefined) => {
    const raw = v === null || v === undefined ? "" : String(v);
    const s = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
