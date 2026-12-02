/**
 * Supabase(PostgREST)는 한 번 요청에 최대 1000줄(프로젝트 기본값)만 돌려준다.
 * 넘는 줄은 에러 없이 빠지므로, 전체가 필요한 목록(플레이 기록·알림·점수 기록 등)은 이 함수로 나눠 읽는다.
 *
 * page(from, to)는 같은 조건의 쿼리에 .range(from, to)를 붙여 돌려줘야 한다.
 * 나눠 읽는 동안 순서가 흔들리지 않게 쿼리에 .order(...)를 꼭 넣는다(마지막에 "id" 같은 고유 열).
 */
export const PAGE_SIZE = 1000;

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  pageSize: number = PAGE_SIZE,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < pageSize) return out;
  }
}
