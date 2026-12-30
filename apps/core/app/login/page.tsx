"use client";

import { useEffect, useState } from "react";
import { BrandLogoIcon } from "@/components/SuiteIcons";

const OIDC_ERROR_MESSAGES: Record<string, string> = {
  account_not_linked: "Esta conta imobOS (SSO) ainda não está vinculada ao painel Neural.",
  invalid_state: "Sessão de login expirada ou inválida. Tente entrar novamente.",
  idp_unavailable: "Serviço de login único (Keycloak) indisponível no momento. Tente novamente em instantes.",
  idp_denied: "Autenticação cancelada ou negada no login único.",
  auth_failed: "Não foi possível validar o retorno do login único. Tente novamente.",
  disabled: "Login único (SSO) não está habilitado neste ambiente.",
};

export default function LoginPage() {
  const [errorMsg, setErrorMsg] = useState("");
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("oidc_error");
    if (code) {
      setErrorMsg(OIDC_ERROR_MESSAGES[code] ?? "Não foi possível concluir o login único (SSO).");
      window.history.replaceState({}, "", "/login");
    }
  }, []);

  return (
    <div
      className="neural-shell"
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
      }}
    >
      <div
        className="imobos-surface-card"
        style={{
          width: "100%",
          maxWidth: "420px",
          display: "flex",
          flexDirection: "column",
          gap: "20px",
          padding: "32px 28px",
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "10px" }}>
          <span className="neural-brand-mark" aria-hidden="true" style={{ width: "42px", height: "42px" }}>
            <BrandLogoIcon />
          </span>
          <h1 className="imobos-page-title" style={{ fontSize: "1.5rem", margin: 0 }}>
            imobOS Neural
          </h1>
          <p className="imobos-muted" style={{ margin: 0, fontSize: "0.9rem" }}>
            Central de comando da suíte imobOS. Entre com sua conta única (<span className="imobos-mono">auth.imobos.win</span>).
          </p>
        </div>

        {errorMsg && (
          <div className="neural-error-banner" role="alert" style={{ margin: 0 }}>
            {errorMsg}
          </div>
        )}

        <button
          type="button"
          className="neural-btn neural-btn-primary"
          disabled={redirecting}
          style={{ width: "100%", justifyContent: "center", padding: "12px 16px" }}
          onClick={() => {
            setRedirecting(true);
            setErrorMsg("");
            window.location.href = "/api/auth/login";
          }}
        >
          {redirecting ? "Redirecionando..." : "Entrar com imobOS (SSO)"}
        </button>

        <p className="imobos-muted" style={{ margin: 0, fontSize: "0.78rem" }}>
          A mesma sessão funciona para <strong>CRM</strong> e <strong>DMFlow</strong> sem precisar de senha separada.
        </p>
      </div>
    </div>
  );
}
