import { describe, it, expect, afterEach } from "vitest";
import { getEmailSender } from "@/lib/email/resend";

const KEY = process.env.RESEND_API_KEY;
const FROM = process.env.RESEND_FROM;
afterEach(() => {
  if (KEY === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = KEY;
  if (FROM === undefined) delete process.env.RESEND_FROM; else process.env.RESEND_FROM = FROM;
});

describe("getEmailSender", () => {
  it("retorna null sem RESEND_API_KEY", () => {
    delete process.env.RESEND_API_KEY;
    process.env.RESEND_FROM = "Grupo RTX <x@y.com>";
    expect(getEmailSender()).toBeNull();
  });
  it("retorna null sem RESEND_FROM", () => {
    process.env.RESEND_API_KEY = "re_test";
    delete process.env.RESEND_FROM;
    expect(getEmailSender()).toBeNull();
  });
  it("retorna um sender com send() quando ambas presentes", () => {
    process.env.RESEND_API_KEY = "re_test";
    process.env.RESEND_FROM = "Grupo RTX <x@y.com>";
    const sender = getEmailSender();
    expect(sender).not.toBeNull();
    expect(typeof sender!.send).toBe("function");
  });
});
