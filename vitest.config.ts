import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    setupFiles: ["tests/setup.ts"],
    include: ["tests/**/*.test.ts"],
    testTimeout: 20000,
    // Os testes de integração compartilham UMA instância local do Postgres
    // (fixtures em auth.users/branches/goals/contributions etc.). Rodar arquivos
    // em paralelo os faz interferir entre si — a geração de comissões (M4) varre
    // advisors/executives globalmente e expôs a corrida. Serializar os arquivos
    // torna a suíte determinística (roda em ~6s); os testes puros não se importam.
    fileParallelism: false,
  },
});
