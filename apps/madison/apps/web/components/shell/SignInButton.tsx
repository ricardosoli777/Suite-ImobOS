'use client';

import { useState } from 'react';

import { usePageRuns } from '@/hooks/use-page-runs';
import { loginAddress } from '@/libs/addresses';
import { authClient } from '@/libs/auth/client';
import { cn } from '@/libs/utils/cn';

import { ZernioButton } from './ZernioButton';

/** "Log in with Zernio" (or "Entrar com imobOS (SSO)" when `provider="imobos"`). `next`: where the person goes on (`returnAddress`), else the first page. */
export function SignInButton({ next = null, provider = 'zernio' }: { next?: string | null; provider?: 'zernio' | 'imobos' }) {
  const [pending, setPending] = useState(false);
  const runs = usePageRuns();
  const signIn = async () => {
    setPending(true);
    // On success the browser leaves for the IdP; on failure the IdP or better-auth sends it back to /?error=<code>.
    const { error } = await authClient.signIn.social({
      provider,
      callbackURL: next ?? '/',
      errorCallbackURL: loginAddress({ next }),
    });
    if (error) {
      window.location.assign(loginAddress({ error: error.code ?? 'sign_in_failed', next }));
    }
  };
  if (provider === 'imobos') {
    return (
      <button
        type="button"
        onClick={() => void signIn()}
        disabled={pending || !runs}
        aria-busy={pending || !runs}
        className={cn(
          'inline-flex h-11 w-full items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent bg-foreground px-5 font-sans text-[16px] font-medium leading-6 text-background transition-colors duration-150 hover:bg-foreground/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:cursor-wait',
          pending && 'opacity-80',
        )}
      >
        {pending ? 'Redirecionando…' : 'Entrar com imobOS (SSO)'}
      </button>
    );
  }
  return <ZernioButton words="Log in with" pending={pending} onClick={() => void signIn()} />;
}
