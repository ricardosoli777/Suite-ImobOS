import { afterEach, beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({
  create: vi.fn(),
  send: vi.fn(),
  env: {
    GMAIL_USER: "qa@gmail.com",
    GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop",
    GMAIL_SMTP_PORT: 587,
    EMAIL_FROM: "DMFlow <qa@gmail.com>",
  },
}));

vi.mock("../../env", () => ({ env: mock.env }));
vi.mock("nodemailer", () => ({ default: { createTransport: mock.create } }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  mock.env.GMAIL_USER = "qa@gmail.com";
  mock.env.GMAIL_APP_PASSWORD = "abcd efgh ijkl mnop";
  mock.env.GMAIL_SMTP_PORT = 587;
  mock.env.EMAIL_FROM = "DMFlow <qa@gmail.com>";
  mock.create.mockReturnValue({ sendMail: mock.send });
  mock.send.mockResolvedValue({});
});

afterEach(() => {
  delete process.env.RESEND_API_KEY;
  vi.unstubAllGlobals();
});

it.each([587, 465])("Gmail porta %s com TLS e senha de aplicativo sem espaços", async port => {
  mock.env.GMAIL_SMTP_PORT = port;
  const { sendTransactionalEmail } = await import("../email");
  await sendTransactionalEmail("owner@example.com", "Teste", "<p>Teste</p>");
  expect(mock.create).toHaveBeenCalledWith(
    expect.objectContaining({
      host: "smtp.gmail.com",
      port,
      secure: port === 465,
      requireTLS: true,
      auth: { user: "qa@gmail.com", pass: "abcdefghijklmnop" },
    }),
  );
  expect(mock.send).toHaveBeenCalledWith(expect.objectContaining({ to: "owner@example.com" }));
});

it("falha explicitamente quando GMAIL_USER ou GMAIL_APP_PASSWORD estão ausentes", async () => {
  mock.env.GMAIL_USER = "";
  mock.env.GMAIL_APP_PASSWORD = "";
  const { sendTransactionalEmail } = await import("../email");
  await expect(sendTransactionalEmail("owner@example.com", "Teste", "<p>Teste</p>")).rejects.toThrow(
    "GMAIL_USER",
  );
  expect(mock.create).not.toHaveBeenCalled();
});

it("falha explicitamente quando GMAIL_USER é inválido", async () => {
  mock.env.GMAIL_USER = "usuario-invalido";
  const { sendTransactionalEmail } = await import("../email");
  await expect(sendTransactionalEmail("owner@example.com", "Teste", "<p>Teste</p>")).rejects.toThrow(
    "Configuração de Gmail SMTP inválida",
  );
  expect(mock.create).not.toHaveBeenCalled();
});

it("ignora RESEND_API_KEY legada e nunca chama api.resend.com", async () => {
  process.env.RESEND_API_KEY = "re_legacy_key_should_be_ignored";
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const { sendTransactionalEmail } = await import("../email");
  await sendTransactionalEmail("owner@example.com", "Teste", "<p>Teste</p>");
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(mock.send).toHaveBeenCalledOnce();
});
