/** Common capture field names used by existing and user-authored flows. */
export function contactChannels(attributes: unknown): { email: string; phone: string } {
  const values = attributes && typeof attributes === "object" && !Array.isArray(attributes) ? attributes as Record<string, unknown> : {};
  const find = (keys: string[]) => keys.map(key => values[key]).find(value => typeof value === "string" && value.trim()) as string | undefined;
  return { email: find(["email", "e-mail", "e_mail"]) ?? "", phone: find(["phone", "telefone", "whatsapp", "celular", "phone_number"]) ?? "" };
}
