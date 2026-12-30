"use client";

import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { api, API_URL } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const OIDC_ERROR_MESSAGES: Record<string, string> = {
  cancelled: "Login cancelado no imobOS.",
  invalid_state: "Sessão de login inválida. Tente entrar novamente.",
  expired: "A tentativa de login expirou. Tente novamente.",
  unlinked: "Sua conta imobOS ainda não está vinculada ao DMFlow. Solicite liberação ao administrador.",
  email_unverified: "Seu e-mail precisa estar verificado no imobOS para acessar o DMFlow.",
  token_exchange: "Não foi possível validar o retorno do imobOS. Tente novamente.",
  verification_failed: "Não foi possível confirmar sua identidade imobOS. Tente novamente.",
  unavailable: "Login centralizado imobOS temporariamente indisponível.",
};

function LoginForm() {
  const searchParams = useSearchParams();
  const invitationToken = searchParams.get("invitation") ?? undefined;
  const oidcErrorCode = searchParams.get("oidc_error") ?? undefined;

  const [oidcEnabled, setOidcEnabled] = useState(false);
  const [showEmailFallback, setShowEmailFallback] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(
    oidcErrorCode ? (OIDC_ERROR_MESSAGES[oidcErrorCode] ?? "Não foi possível concluir o login centralizado.") : null,
  );
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    api
      .get<{ enabled: boolean }>("/auth/oidc/config")
      .then((res) => {
        if (active && res.enabled) setOidcEnabled(true);
      })
      .catch(() => { /* fallback silencioso para login por e-mail */ });
    return () => { active = false; };
  }, []);

  function handleOidcLogin() {
    const params = new URLSearchParams();
    if (invitationToken) params.set("invitation", invitationToken);
    const qs = params.toString();
    window.location.href = `${API_URL}/auth/oidc/login${qs ? `?${qs}` : ""}`;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await api.post<{ status: "sent" | "registration_required" }>("/auth/magic-link", { email, invitationToken });
      if (result.status === "registration_required") {
        setError("Este e-mail ainda não tem cadastro. Crie sua conta para entrar.");
      } else {
        setSent(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não consegui enviar o link. Tente de novo em instantes.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Entrar no imobOS · Automação</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {oidcEnabled && !sent && (
            <div className="space-y-3">
              <Button type="button" className="w-full" onClick={handleOidcLogin}>
                Entrar com imobOS (SSO)
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                Acesso unificado pelo Keycloak da suíte imobOS, sem link por e-mail.
              </p>
              {error && !showEmailFallback && <p className="text-sm text-danger">{error}</p>}
              <button
                type="button"
                onClick={() => setShowEmailFallback((v) => !v)}
                className="w-full text-center text-xs text-muted-foreground underline hover:text-foreground"
              >
                {showEmailFallback ? "Ocultar login alternativo por e-mail" : "Ou entrar com link por e-mail (alternativo)"}
              </button>
            </div>
          )}

          {sent ? (
            <p className="text-sm text-muted-foreground">
              Te mandamos um link de acesso pra <span className="font-medium text-foreground">{email}</span>.
              Abra seu e-mail e clique no link pra entrar (expira em 15 minutos).
            </p>
          ) : (!oidcEnabled || showEmailFallback) && (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <input
                type="email"
                placeholder="Seu e-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-[var(--radius)] border border-border bg-background p-2 text-sm outline-none focus:ring-2 focus:ring-primary"
                required
              />
              {invitationToken && (
                <p className="text-xs text-muted-foreground">
                  Entrando via convite — use o mesmo e-mail que recebeu o convite.
                </p>
              )}
              {error && <p className="text-sm text-danger">{error}</p>}
              <Button type="submit" disabled={loading} variant={oidcEnabled ? "secondary" : "primary"}>
                {loading ? "Enviando..." : "Mandar link de acesso"}
              </Button>
              <p className="text-center text-sm text-muted-foreground">
                Ainda não tem conta?{" "}
                <Link className="text-primary underline" href={invitationToken ? `/register?invitation=${encodeURIComponent(invitationToken)}` : "/register"}>
                  Cadastre-se
                </Link>
              </p>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
