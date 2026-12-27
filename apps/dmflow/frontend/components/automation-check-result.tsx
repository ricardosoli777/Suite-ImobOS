import React from "react";

export type AutomationCheck = {
  ok: boolean;
  checkedAt: string;
  checks: Array<{ id: string; label: string; ok: boolean; detail: string }>;
  deliveryVerified: false;
  message: string;
};

export function AutomationCheckResult({ result }: { result: AutomationCheck }) {
  return (
    <div role="status" className="flex flex-col gap-2">
      <p className={result.ok ? "font-medium text-success" : "font-medium text-danger"}>
        {result.ok ? "Configuração verificada" : "Verificação encontrou pendências"}
      </p>
      <ul className="flex flex-col gap-1">
        {result.checks.map((check) => (
          <li key={check.id} className={check.ok ? "text-success" : "text-danger"}>
            {check.ok ? "OK" : "Falhou"} — {check.label}: {check.detail}
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{result.message}</p>
    </div>
  );
}
