"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, setSession, type WorkspaceMembership } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function OidcLoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/auth/oidc/exchange`, {
      method: "POST",
      credentials: "include",
    })
      .then(async (res) => {
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "Sessão OIDC expirada ou inválida.");
        }
        return res.json() as Promise<{ token: string; workspaces: WorkspaceMembership[] }>;
      })
      .then((res) => {
        if (!active) return;
        setSession(res.token, res.workspaces);
        router.replace("/");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Não foi possível concluir o login centralizado.");
      });
    return () => { active = false; };
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center bg-muted/30">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Entrando com imobOS...</CardTitle>
        </CardHeader>
        <CardContent>
          {error ? (
            <div className="space-y-3 text-sm">
              <p className="text-danger">{error}</p>
              <Link className="text-primary underline" href="/login">
                Voltar ao login
              </Link>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Confirmando sua sessão centralizada, um instante...</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
