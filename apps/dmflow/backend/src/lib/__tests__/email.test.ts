import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  create: vi.fn(), send: vi.fn(),
  env: { RESEND_API_KEY: "", GMAIL_USER: "qa@gmail.com", GMAIL_APP_PASSWORD: "abcd efgh ijkl mnop", GMAIL_SMTP_PORT: 587, EMAIL_FROM: "DMFlow <qa@gmail.com>" },
}));
vi.mock("../../env", () => ({ env: mock.env }));
vi.mock("nodemailer", () => ({ default: { createTransport: mock.create } }));
beforeEach(() => { vi.resetModules(); vi.clearAllMocks(); mock.env.GMAIL_SMTP_PORT = 587; mock.create.mockReturnValue({ sendMail: mock.send }); mock.send.mockResolvedValue({}); });
it.each([587, 465])("Gmail porta %s com TLS e senha de aplicativo sem espaços", async port => {
  mock.env.GMAIL_SMTP_PORT = port;
  const { sendTransactionalEmail } = await import("../email");
  await sendTransactionalEmail("owner@example.com", "Teste", "<p>Teste</p>");
  expect(mock.create).toHaveBeenCalledWith(expect.objectContaining({ host: "smtp.gmail.com", port, secure: port === 465, requireTLS: true, auth: { user: "qa@gmail.com", pass: "abcdefghijklmnop" } }));
  expect(mock.send).toHaveBeenCalledWith(expect.objectContaining({ to: "owner@example.com" }));
});
