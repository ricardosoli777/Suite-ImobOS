import type { AgentLogin } from '@madison/core/madison/agent-login';

/** One step: what to do, and the command or the setting it is about, shown as code on its own line. */
export interface SignInStep {
  text: string;
  code?: string;
}

/**
 * How a person signs Madison in to Claude in this setup. `key`: the field of the Anthropic API key, with the login of a subscription
 * as the second way. `command`: the command alone. `steps`: a credential in the settings of the agent that a person wrote there, and
 * only they can change. Sign-in is always Anthropic's own (docs/user/claude-login.md).
 */
export type SignIn = { way: 'key' | 'command' | 'steps'; reason: string | null; steps: SignInStep[] };

const RESTART: Record<AgentLogin['setup'], SignInStep> = {
  computer: { text: 'Reinicie o serviço do agente do Madison.' },
  docker: { text: 'Inicie o agente novamente com o novo valor:', code: 'docker compose up -d agent' },
};

/** The way in, and why the login of before does not work; no reason when there was none. */
export function signInOf({ setup, kind, setting, loginSource }: Omit<AgentLogin, 'state' | 'plan'>): SignIn {
  const docker = setup === 'docker';
  // The page can store a key only for an agent in Docker, and only one from after `loginSource` asks for it.
  const way = docker && loginSource !== undefined ? 'key' : 'command';
  // A login of .env that does not work, and Claude Code did not say of which kind: the page has no field then, because .env wins.
  if (docker && loginSource === 'settings' && (kind === null || kind === 'login'))
    return { way: 'command', reason: 'O Claude não aceita o login definido no .env.', steps: [] };
  if (kind === null) return { way, reason: null, steps: [] };
  if (kind === 'login') return { way, reason: 'Seu login do Claude expirou.', steps: [] };
  if (kind === 'token')
    return docker
      ? { way: 'command', reason: 'O Claude não aceita o token de assinatura definido no .env.', steps: [] }
      : {
          way: 'steps',
          reason: 'O Claude não aceita o token de assinatura do agente do Madison.',
          steps: [
            { text: 'Remova esta configuração do agente:', code: setting ?? 'CLAUDE_CODE_OAUTH_TOKEN' },
            { text: 'Execute este comando e faça login na Anthropic:', code: 'claude auth login' },
            RESTART[setup],
          ],
        };
  if (kind === 'api_key') {
    // `null`: the saved key was just removed, and the agent has not looked again yet.
    if (docker && loginSource === null) return { way: 'key', reason: null, steps: [] };
    if (loginSource === 'app') return { way: 'key', reason: 'O Claude não aceita a API Key salva.', steps: [] };
    return {
      way: 'steps',
      reason: docker ? 'O Claude não aceita a API Key definida no .env.' : 'O Claude não aceita a API Key do agente do Madison.',
      steps: [
        docker
          ? { text: 'Defina uma chave válida no arquivo .env ao lado do compose.yaml:', code: `${setting ?? 'ANTHROPIC_API_KEY'}=<a chave>` }
          : { text: 'Defina uma chave válida nesta configuração do agente:', code: setting ?? 'ANTHROPIC_API_KEY' },
        RESTART[setup],
      ],
    };
  }
  if (kind === 'cloud')
    return {
      way: 'steps',
      reason: 'Seu provedor de nuvem não aceita as credenciais do agente do Madison.',
      steps: [
        {
          text: docker
            ? 'Corrija as credenciais de nuvem no arquivo .env.claude ao lado do compose.yaml.'
            : 'Corrija as credenciais de nuvem nas configurações do agente.',
        },
        RESTART[setup],
      ],
    };
  return {
    way: 'steps',
    reason: 'O Claude não aceita a credencial do agente do Madison.',
    steps: [
      { text: 'Corrija a credencial nas configurações do Claude Code, por exemplo o script nesta opção:', code: 'apiKeyHelper' },
      RESTART[setup],
    ],
  };
}
