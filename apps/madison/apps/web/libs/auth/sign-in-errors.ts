import { ZERNIO_KEEPS_ALL, ZERNIO_NEEDS_WRITE } from '@madison/core/madison/setup/cloud-keys-contract';

// Codes the sign-in can end with (`/?error=<code>`), and what the login page says for each.
export const NOT_STAFF = 'not_staff';
export const EMAIL_NOT_VERIFIED = 'email_not_verified';
/** No session, or one that has ended: not a failed sign-in, so the page says it plainly. */
export const SIGNED_OUT = 'signed_out';
// Local sign-in (`local-auth.ts`).
export const NOT_LOCAL = 'not_local';
export const OPEN_TO_NETWORK = 'open_to_network';
export const TOO_MANY_TRIES = 'too_many_tries';
export const WRONG_KEY = 'wrong_key';
/** Madison has a key already, and only that one logs in: a new key of the same account does not. One code for a key in the settings, one for a stored key. */
export const NOT_THE_KEY_IN_ENV = 'not_the_key_in_env';
export const NOT_THE_KEY_ON_FILE = 'not_the_key_on_file';
export const NO_KEY_ON_FILE = 'no_key_on_file';
/** The database is of an earlier Madison with another company folder (another workspace.id in madison.yaml). */
export const OTHER_COMPANY_FOLDER = 'other_company_folder';
export const KEY_NOT_CHECKED = 'key_not_checked';
/** The key on file, which Zernio does not take any more: a new key does not log in either, the owner's Zernio login does. */
export const KEY_ENDED = 'key_ended';
export const NOT_OWNER = 'not_owner';
export const LOCAL_SIGN_IN_FAILED = 'local_sign_in_failed';
// "Log in with Zernio" of a self-hosted Madison (`local-zernio-login.ts`).
export const NOT_OWNER_ACCOUNT = 'not_owner_account';
export const OTHER_LOCAL_ADDRESS = 'other_local_address';
export const NOT_A_FULL_KEY = 'not_a_full_key';
export const SETTINGS_KEY_NOT_OWNER = 'settings_key_not_owner';
export const OTHER_ZERNIO_WORKSPACE = 'other_zernio_workspace';
export const OWNER_NOT_KNOWN = 'owner_not_known';
export const STORED_KEY_REFUSED = 'stored_key_refused';
export const LOGIN_TIMED_OUT = 'login_timed_out';
export const LOGIN_KEPT = 'login_kept';
export const LOGIN_NO_ADS = 'login_no_ads';
export const LOGIN_NOT_STORED = 'login_not_stored';
export const ZERNIO_KEY_IN_SETTINGS = 'zernio_key_in_settings';
/** Zernio's own code when the person says no on its page. */
export const ZERNIO_CANCELLED = 'access_denied';
// Log in with Google of a hosted Madison (`cloud-auth.ts`).
export const SIGN_IN_FAILED = 'sign_in_failed';
/** Madison itself failed after Google or Zernio sent the person back (app/api/auth): an invite is not in the address any more. */
export const SIGN_IN_BROKE = 'sign_in_broke';
/** better-auth's own code: this browser has no open login for the address that Google or Zernio sent it to. */
export const STATE_MISMATCH = 'state_mismatch';
/** An address that is already another Google account's user (cloud-auth.ts), better-auth's own code for it. */
export const ACCOUNT_NOT_LINKED = 'account_not_linked';
export const GOOGLE_EMAIL_NOT_VERIFIED = 'google_email_not_verified';
/** The same of Zernio (`cloud-zernio.ts`), and a Zernio account whose address Madison did not get. */
export const ZERNIO_EMAIL_NOT_VERIFIED = 'zernio_email_not_verified';
export const ZERNIO_EMAIL_NOT_SHARED = 'zernio_email_not_shared';
/** The address is a user's already, who signs in with another Zernio account (`mayAddAccount`). */
export const OTHER_ZERNIO_ACCOUNT = 'other_zernio_account';
/** A Zernio login met the address of a user who is there already: one sign-in with Google joins them (`joinHeld`). */
export const ADDRESS_IN_USE = 'address_in_use';
/** The same page, opened again with Back while that sign-in was open: a person who finished it goes on to the app. */
export const JOIN_AGAIN = 'join_again';
/** For that sign-in: another Google account than the user's, and a join that is over. */
export const JOIN_OTHER_GOOGLE = 'join_other_google';
export const JOIN_ENDED = 'join_ended';
/** Where people sign in with Zernio alone: a Google account that has no user here, and one whose user has a Zernio login. */
export const GOOGLE_NOT_KNOWN = 'google_not_known';
export const GOOGLE_MOVED = 'google_moved';
export const DISPOSABLE_EMAIL = 'disposable_email';
/** No new workspace is free now (today's are taken, or sign-ups are closed): the login page opens `/waitlist`. */
export const WAITLISTED = 'waitlisted';
const WORKSPACE_USED = 'workspace_used';
/** The account's last workspace used up its limit of this month, or staff suspended it (madison/cloud/new-workspace.ts). */
const WORKSPACE_USED_MONTH = 'workspace_used_month';
const WORKSPACE_SUSPENDED = 'workspace_suspended';
/** A session whose workspace is gone, or that no longer counts the person as a member. */
export const NO_WORKSPACE = 'no_workspace';
export const TURNSTILE_FAILED = 'turnstile_failed';
/** Turnstile's script did not load, or gave no answer in time: an ad blocker, or a network that stops it. */
export const TURNSTILE_BLOCKED = 'turnstile_blocked';
/** An invite link (`/?invite=<token>`) that does not let this person in (members/join.ts). */
export const INVITE_NOT_VALID = 'invite_not_valid';
export const INVITE_OTHER_EMAIL = 'invite_other_email';

/** Google or Zernio had let the person in, and Madison's own part failed. */
export const SIGN_IN_OURS = 'sign_in_ours';
/** Google or Zernio had let the person in, and what failed after it is not known. The way back has lost the invite that the person can have. */
export const SIGN_IN_CUT = 'sign_in_cut';
/**
 * What the page says for a code that Zernio's login page sent back: only these two are a fault at Zernio that can be over in a minute. Each
 * other one, but a "no" of the person, means that Madison's own request was wrong.
 */
export const codeOfRefusal = (error: string | null | undefined): string =>
  error === 'server_error' || error === 'temporarily_unavailable' ? ZERNIO_NOT_FINISHED : LOGIN_REFUSED;
/** Zernio did not take Madison's own request: no second try and no other account changes that. */
export const LOGIN_REFUSED = 'login_refused';
/** The start of a login got a refusal, or no answer. */
export const SIGN_IN_NOT_STARTED = 'sign_in_not_started';
/** Zernio sent the person back with an error, or did not answer Madison's questions about them. */
export const ZERNIO_NOT_FINISHED = 'zernio_not_finished';

/** Also for better-auth's own codes when it cannot read the state of a sign-in on the way back, or finds none. */
const BROKE = 'O Madison não conseguiu concluir o login. Tente novamente em um minuto.';
const OPEN_INVITE = 'Se você tiver um link de convite, abra-o novamente primeiro.';
const OURS = 'O login funcionou, mas o Madison não conseguiu finalizá-lo. Isso ocorreu do nosso lado. Tente novamente em um minuto.';
const NOT_FINISHED = 'O login não foi concluído. Tente novamente.';

/** A restart in Docker keeps the old settings, so the texts about .env name the command that reads them again. */
const READ_ENV = 'reinicie o Madison (docker compose up -d na pasta do módulo)';

const MESSAGES: Record<string, string> = {
  [OTHER_ZERNIO_ACCOUNT]: 'Este e-mail já está em uso no Madison com outra conta Zernio. Entre com essa conta.',
  [SIGNED_OUT]: 'Você saiu da sua conta. Entre novamente para continuar.',
  [NOT_STAFF]: 'Esta conta não está na lista autorizada deste Madison. Entre com outra conta ou fale com o administrador.',
  [EMAIL_NOT_VERIFIED]: 'Seu e-mail ainda não foi verificado no Zernio. Verifique-o no Zernio e tente entrar novamente.',
  // better-auth's code when Zernio's userinfo has no email: the token was granted without the `email` scope.
  email_not_found:
    'O Zernio não compartilhou o e-mail desta conta, então o Madison não consegue confirmar seu acesso. Peça ao administrador para revisar o cliente Zernio do Madison.',
  // Zernio's authorize page: Madison's OAuth client is not registered for `accounts:read email`.
  invalid_scope: 'O cliente Zernio do Madison ainda não está configurado para login por e-mail. Peça ao administrador para adicionar o escopo email.',
  [NOT_LOCAL]: 'O login local funciona apenas neste computador. Abra o Madison em 127.0.0.1 ou localhost.',
  [OPEN_TO_NETWORK]:
    'Outras máquinas podem acessar a porta do Madison, então o login local está desativado. Inicie o Madison com -H 127.0.0.1.',
  [TOO_MANY_TRIES]: 'Muitas tentativas. Aguarde um minuto e tente novamente.',
  [WRONG_KEY]: 'Esta chave não foi aceita. Verifique-a ou gere uma nova.',
  [KEY_ENDED]: 'O Zernio não aceita mais esta chave. Volte e entre com o Zernio. Depois troque a chave em Configurações.',
  [NOT_THE_KEY_IN_ENV]: `Esta chave não foi aceita: o Madison usa a que está no .env. Se você não tem mais essa chave, coloque uma nova no .env e ${READ_ENV}.`,
  [NOT_THE_KEY_ON_FILE]: 'Esta chave não foi aceita: o Madison usa outra chave. Volte e entre com o Zernio.',
  [NO_KEY_ON_FILE]: `O Madison não tem nenhuma chave salva para comparar. Defina ZERNIO_API_KEY no .env e ${READ_ENV}.`,
  [OTHER_COMPANY_FOLDER]: `Os dados do Madison pertencem a outra pasta de empresa. Copie a pasta original para cá ou defina MADISON_COMPANY_DIR no .env. Depois ${READ_ENV}.`,
  [KEY_NOT_CHECKED]: 'O Madison não conseguiu acessar o Zernio. Tente novamente em instantes.',
  [NOT_OWNER]: 'Você não é o proprietário. Entre com a chave do proprietário.',
  [LOCAL_SIGN_IN_FAILED]:
    'O Madison não conseguiu concluir o login. Tente novamente. Se o erro continuar, verifique docker compose logs web na pasta do Madison.',
  [NOT_OWNER_ACCOUNT]:
    'Este Madison pertence a outra conta Zernio. Entre com essa conta. Para trocar o proprietário, execute scripts/new-owner na pasta do Madison.',
  [OTHER_LOCAL_ADDRESS]:
    'O Zernio redireciona de volta para a porta em que o Madison está rodando. Abra o Madison em http://127.0.0.1 nessa porta e tente novamente.',
  [NOT_A_FULL_KEY]: 'Esta chave não tem permissão total. Use uma chave com leitura e escrita completas no Zernio.',
  [SETTINGS_KEY_NOT_OWNER]: `A chave Zernio nas configurações pertence a outra conta Zernio que não é a do proprietário. Coloque uma chave do proprietário no .env e ${READ_ENV}.`,
  [OTHER_ZERNIO_WORKSPACE]: 'Este Madison trabalha com outro workspace do Zernio. Escolha esse workspace no Zernio e tente novamente.',
  [OWNER_NOT_KNOWN]: `O Madison tem dados, mas não consegue identificar o proprietário. Defina ZERNIO_API_KEY no .env e ${READ_ENV}.`,
  [STORED_KEY_REFUSED]: `O Zernio não aceita mais a API Key deste Madison. Entre com essa chave mais uma vez e reconecte o Zernio em Configurações. Se não a tiver mais, defina ZERNIO_API_KEY no .env e ${READ_ENV}.`,
  [LOGIN_TIMED_OUT]: 'O login expirou antes de ser concluído. Tente novamente.',
  [LOGIN_KEPT]: `O Zernio concedeu apenas leitura, então nada foi alterado. Tente novamente: ${ZERNIO_NEEDS_WRITE}.`,
  [LOGIN_NO_ADS]: `O Zernio não concedeu acesso aos seus anúncios, então nada foi alterado. Tente novamente e, na página do Zernio, ${ZERNIO_KEEPS_ALL}.`,
  [LOGIN_NOT_STORED]: `O Madison não conseguiu salvar o login: defina MADISON_SECRET_KEY no .env (64 caracteres hexadecimais 0-9 e a-f) e ${READ_ENV}.`,
  [ZERNIO_KEY_IN_SETTINGS]: 'O Madison usa a chave Zernio do .env. Entre com essa chave.',
  [ZERNIO_CANCELLED]: 'Você cancelou a etapa no Zernio. Nada foi alterado. Tente novamente quando estiver pronto.',
  [SIGN_IN_FAILED]: NOT_FINISHED,
  [SIGN_IN_NOT_STARTED]: 'O Madison não conseguiu iniciar o login. Recarregue a página e tente novamente.',
  [ZERNIO_NOT_FINISHED]: 'O Zernio não concluiu o login. Tente novamente em um minuto.',
  [LOGIN_REFUSED]: 'O Madison não conseguiu concluir o login. Verifique os logs do serviço web para detalhes.',
  [SIGN_IN_BROKE]: BROKE,
  [SIGN_IN_OURS]: BROKE,
  [SIGN_IN_CUT]: BROKE,
  internal_server_error: BROKE,
  [STATE_MISMATCH]: BROKE,
  [GOOGLE_EMAIL_NOT_VERIFIED]: 'O Google ainda não verificou o e-mail desta conta. Verifique-o no Google e tente entrar novamente.',
  [DISPOSABLE_EMAIL]: 'O Madison não aceita e-mails descartáveis. Entre com sua conta de trabalho ou pessoal.',
  [WAITLISTED]: 'O Madison não tem workspace disponível agora. Você entrou na lista de espera.',
  [WORKSPACE_USED]: 'Esta conta atingiu o limite de novos workspaces hoje. Tente novamente amanhã ou peça um convite.',
  [WORKSPACE_USED_MONTH]:
    'Esta conta atingiu o limite gratuito deste mês. Tente no próximo mês ou peça um convite.',
  [WORKSPACE_SUSPENDED]:
    'O workspace desta conta foi suspenso. O proprietário de outro workspace ainda pode convidar você.',
  [NO_WORKSPACE]: 'Você não faz mais parte deste workspace. Entre novamente.',
  [TURNSTILE_FAILED]: 'A verificação de segurança não foi aprovada. Tente novamente.',
  [TURNSTILE_BLOCKED]:
    'A verificação de segurança não carregou. Um bloqueador de anúncios ou rede pode estar impedindo challenges.cloudflare.com.',
  [INVITE_NOT_VALID]:
    'Este link de convite é inválido: já foi usado, cancelado ou expirou. Se já entrou, faça login novamente. Caso contrário, peça um novo convite.',
  [INVITE_OTHER_EMAIL]: 'Este convite é para outro endereço de e-mail. Entre com a conta correspondente.',
};

/** What a hosted Madison (Log in with Google) says differently, for codes that the other sign-ins can give too. */
const CLOUD_MESSAGES: Record<string, string> = {
  [LOGIN_REFUSED]: 'O Madison não conseguiu concluir o login. Contate o suporte.',
  [SIGN_IN_BROKE]: `${BROKE} ${OPEN_INVITE}`,
  internal_server_error: `${BROKE} ${OPEN_INVITE}`,
  [SIGN_IN_OURS]: OURS,
  [SIGN_IN_CUT]: `O Madison não conseguiu concluir o login. Tente novamente em um minuto. ${OPEN_INVITE}`,
  // This browser has no start for the login: it took too long, a later press on the button replaced it, or it began in another browser.
  [STATE_MISMATCH]: `Este login não pode mais ser usado ou começou em outro navegador. Entre novamente aqui. ${OPEN_INVITE}`,
  // better-auth: the address is a user's already, through another Google account. Account linking is off.
  account_not_linked: 'Este e-mail pertence a outra conta Google no Madison. Entre com essa conta.',
};

const OTHER_ACCOUNT =
  'Este e-mail está em uso no Madison com outra conta. Entre com a conta usada anteriormente ou contate o suporte.';

const JOIN_WITH_GOOGLE =
  'Este endereço já usa o Madison. Entre com Google uma vez para vincular seu login Zernio. Se não usava Google antes, entre com sua conta Zernio ou contate o suporte.';

/** The words of a hosted Madison where people sign in with Zernio, alone or beside Google (`MADISON_SIGN_IN`). */
const CLOUD_ZERNIO_MESSAGES: Record<string, string> = {
  access_denied: 'Você não concluiu o login. Nada foi alterado. Tente entrar novamente.',
  [ZERNIO_EMAIL_NOT_VERIFIED]: 'Seu e-mail ainda não foi verificado no Zernio. Verifique-o em zernio.com e tente novamente.',
  [ZERNIO_EMAIL_NOT_SHARED]:
    'O Zernio não compartilhou seu e-mail, então o Madison não consegue identificar você. Entre novamente mantendo o e-mail liberado.',
  [OTHER_ZERNIO_ACCOUNT]: OTHER_ACCOUNT,
  [ADDRESS_IN_USE]: JOIN_WITH_GOOGLE,
  [JOIN_AGAIN]: JOIN_WITH_GOOGLE,
  [JOIN_OTHER_GOOGLE]:
    'Esta é outra conta Google diferente da vinculada a este e-mail. Nada foi alterado. Entre com a conta correta ou contate o suporte.',
  [JOIN_ENDED]: 'A operação levou mais de 10 minutos e nada foi alterado. Entre com o Zernio novamente.',
  [GOOGLE_NOT_KNOWN]: 'Esta conta Google ainda não usa o Madison. Nada foi alterado. Entre com o Zernio.',
  [GOOGLE_MOVED]: 'Esta conta agora usa o Zernio. Entre com o Zernio.',
  [ACCOUNT_NOT_LINKED]: OTHER_ACCOUNT,
  [DISPOSABLE_EMAIL]: 'O Madison não aceita e-mails descartáveis. Entre com sua conta de trabalho ou pessoal.',
  [INVITE_OTHER_EMAIL]: 'Este convite é para outro e-mail. Entre com a conta correspondente.',
};

/** The codes after which one sign-in with Google joins the Zernio login of this browser: the page shows that button alone. */
export const asksGoogleOnce = (code: string | null | undefined): boolean =>
  code === ADDRESS_IN_USE || code === JOIN_AGAIN || code === JOIN_OTHER_GOOGLE;

/** The codes whose text sends the person to support: the page shows the way there beside it. */
const SUPPORT_CODES = new Set([
  LOGIN_REFUSED,
  OTHER_ZERNIO_ACCOUNT,
  ACCOUNT_NOT_LINKED,
  ADDRESS_IN_USE,
  JOIN_AGAIN,
  JOIN_OTHER_GOOGLE,
  GOOGLE_NOT_KNOWN,
]);
export const asksSupport = (code: string | null | undefined): boolean => Boolean(code && SUPPORT_CODES.has(code));

/** The code of an account that may not have its next free workspace now. */
export const noNewWorkspaceCode = (why: 'tomorrow' | 'next-month' | 'suspended' | 'still-there'): string =>
  why === 'next-month' ? WORKSPACE_USED_MONTH : why === 'suspended' ? WORKSPACE_SUSPENDED : WORKSPACE_USED;

/** Fixed codes of better-auth that have no text of their own here: the page says that the login failed, and the log says which one it was. */
const LIBRARY_CODES: ReadonlySet<string> = new Set([
  'state_not_found',
  'state_mismatch',
  'state_security_mismatch',
  'state_invalid',
  'no_code',
  'invalid_code',
  'issuer_missing',
  'issuer_mismatch',
  'oauth_provider_not_found',
  'unable_to_get_user_info',
  'unable_to_link_account',
]);
/** A code for the log: one that Madison or its login library knows, and `other` for any other text of the address. */
export const loggedCode = (code: string): string =>
  LIBRARY_CODES.has(code) || [MESSAGES, CLOUD_MESSAGES, CLOUD_ZERNIO_MESSAGES].some((texts) => Object.hasOwn(texts, code)) ? code : 'other';

/**
 * The text of a code on a hosted Madison's sign-in page: its own words first, and its own text for a code with none. `zernio`:
 * people sign in with Zernio there. `invited`: the page still has the invite, so nobody has to open its link again.
 */
export function cloudSignInErrorMessage(
  code: string | null | undefined,
  { zernio = false, invited = false }: { zernio?: boolean; invited?: boolean } = {},
): string | null {
  if (zernio && code && Object.hasOwn(CLOUD_ZERNIO_MESSAGES, code)) return CLOUD_ZERNIO_MESSAGES[code]!;
  if (code && Object.hasOwn(CLOUD_MESSAGES, code))
    return invited ? CLOUD_MESSAGES[code]!.replace(` ${OPEN_INVITE}`, '') : CLOUD_MESSAGES[code]!;
  return signInErrorMessage(code);
}

/** The text of a code, or `fallback` for a code with none . */
export function signInErrorMessage(code: string | null | undefined, fallback: string = NOT_FINISHED): string | null {
  if (!code) return null;
  // Own keys only: `/?error=__proto__` must not give an object to the page.
  return Object.hasOwn(MESSAGES, code) ? MESSAGES[code]! : fallback;
}
