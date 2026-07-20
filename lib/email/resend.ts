import { Resend } from "resend";

export type EmailSender = {
  send(msg: { to: string[]; subject: string; html: string }): Promise<{ ok: true } | { error: string }>;
};

/** null quando o envio não está configurado (sem RESEND_API_KEY/RESEND_FROM). */
export function getEmailSender(): EmailSender | null {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM;
  if (!apiKey || !from) return null;
  const resend = new Resend(apiKey);
  return {
    async send({ to, subject, html }) {
      try {
        const { error } = await resend.emails.send({ from, to, subject, html });
        if (error) {
          console.error("resend send falhou:", error.message);
          return { error: "Falha ao enviar o email." };
        }
        return { ok: true };
      } catch (err) {
        console.error("resend send exceção:", err);
        return { error: "Falha ao enviar o email." };
      }
    },
  };
}
