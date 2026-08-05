import type { HttpGet } from "@/lib/integrations/types";

/** Wrapper do fetch global para produção; os testes injetam um fake (sem rede). */
export const defaultHttpGet: HttpGet = async (url: string, headers?: Record<string, string>) => {
  const res = await fetch(url, headers ? { headers } : undefined);
  return {
    status: res.status,
    ok: res.ok,
    json: () => res.json(),
    text: () => res.text(),
  };
};
