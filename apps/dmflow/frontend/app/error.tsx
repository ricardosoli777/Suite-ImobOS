"use client";
import Link from "next/link";

export default function ApplicationError({ reset }: { reset: () => void }) {
  return <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center" translate="no">
    <h1 className="text-xl font-semibold">Não foi possível atualizar esta tela</h1>
    <p>Uma solicitação de IA já iniciada será consultada novamente ao voltar à tela de fluxos.</p>
    <button className="rounded border px-4 py-2" onClick={reset}>Tentar novamente</button>
    <Link href="/flows" className="underline">Voltar aos fluxos</Link>
  </main>;
}
