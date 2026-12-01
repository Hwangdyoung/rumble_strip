import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginIdToEmail } from "@/lib/login-id";
import { DemoEntry } from "@/components/DemoEntry";
import { GameEntry } from "@/components/GameEntry";
import { AuthAside } from "@/components/AuthAside";

/**
 * 로그인 화면. 회원가입은 받지 않는다(Supabase에서 가입을 끄고, 관리자가 '담당 관리 → 의료진별'에서 계정을 만든다).
 */
export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "로그인 | 이탈방지턱" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "의료진 전용 이탈방지턱 로그인" },
      { property: "og:title", content: "로그인 | 이탈방지턱" },
      { property: "og:description", content: "의료진 전용 이탈방지턱 로그인" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) navigate({ to: "/dashboard", replace: true });
    });
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    // 아이디만 입력하면(예: admin) 정해진 주소를 붙여 이메일로 바꾼다
    const { error } = await supabase.auth.signInWithPassword({ email: loginIdToEmail(email), password });
    if (error) setError("아이디(이메일) 또는 비밀번호가 올바르지 않습니다.");
    else navigate({ to: "/dashboard", replace: true });
    setLoading(false);
  }

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <GameEntry />
      <DemoEntry />
      <AuthAside />

      <main className="flex flex-col px-6 py-10 sm:px-10 lg:min-h-screen lg:justify-center lg:px-16">
        <div className="w-full max-w-sm lg:mx-auto">
          <h2 className="text-2xl font-semibold tracking-tight">의료진 로그인</h2>
          <p className="mt-1 text-muted-foreground">기관에서 발급한 계정으로 로그인하세요.</p>
          <form onSubmit={onSubmit} className="mt-8 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-base">아이디 또는 이메일</Label>
              <Input
                id="email"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 text-base"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-base">비밀번호</Label>
              <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 text-base" />
            </div>
            {error && <p className="rounded-md border-l-2 border-destructive bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={loading} className="h-12 w-full text-base">
              {loading ? "처리 중…" : "로그인"}
            </Button>
          </form>
          <p className="mt-6 text-[0.95rem] text-muted-foreground">
            초대 코드를 받으셨나요?{" "}
            <Link to="/activate" className="font-semibold text-primary underline-offset-4 hover:underline">
              계정 활성화하기
            </Link>
          </p>
          <p className="mt-6 border-t pt-6 text-sm leading-relaxed text-muted-foreground">
            계정이 없거나 비밀번호를 잊으셨다면 관리자에게 문의해 주세요.
          </p>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground lg:hidden">
            AI는 진단·처방을 바꾸지 않으며, 연락 우선순위 판단을 돕는 보조 도구입니다.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">예시 데이터(가상 환자)이며 실제 의료 데이터가 아닙니다.</p>
        </div>
      </main>
    </div>
  );
}
