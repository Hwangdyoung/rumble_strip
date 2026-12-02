import { describe, expect, it } from "vitest";
import { fetchAllRows } from "./fetch-all";

const fakeTable = (n: number) => {
  const rows = Array.from({ length: n }, (_, i) => i);
  const calls: Array<[number, number]> = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  };
  return { page, calls };
};

describe("fetchAllRows", () => {
  it("한 쪽보다 적으면 한 번만 읽는다", async () => {
    const t = fakeTable(5);
    expect(await fetchAllRows(t.page, 10)).toEqual([0, 1, 2, 3, 4]);
    expect(t.calls).toEqual([[0, 9]]);
  });

  it("쪽 크기를 넘는 줄도 빠짐없이 모은다", async () => {
    const t = fakeTable(25);
    const all = await fetchAllRows(t.page, 10);
    expect(all).toHaveLength(25);
    expect(all.at(-1)).toBe(24);
    expect(t.calls).toEqual([[0, 9], [10, 19], [20, 29]]);
  });

  it("딱 맞아떨어지면 빈 쪽을 한 번 더 확인하고 끝낸다", async () => {
    const t = fakeTable(20);
    expect(await fetchAllRows(t.page, 10)).toHaveLength(20);
    expect(t.calls).toHaveLength(3);
  });

  it("에러는 그대로 던진다", async () => {
    const err = { code: "42501", message: "denied" };
    await expect(fetchAllRows(async () => ({ data: null, error: err }))).rejects.toBe(err);
  });
});
