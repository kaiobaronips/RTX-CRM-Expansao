import postgres, { type Sql } from "postgres";

// Guard anti-browser: este módulo conecta direto no Postgres e BYPASSA a RLS.
// Nunca deve ser importado por código client (por isso não usamos "server-only"
// como dependência extra — o guard abaixo cumpre o mesmo papel sem adicionar dep).
if (typeof window !== "undefined") {
  throw new Error("lib/db.ts não pode ser importado no client (bypassa RLS).");
}

type GlobalWithDb = typeof globalThis & { __rtxDbSingleton?: Sql };

const globalWithDb = globalThis as GlobalWithDb;

/**
 * Singleton de conexão direta ao Postgres (SUPABASE_DB_URL), reusado entre
 * hot-reloads do Next em dev para evitar vazamento de conexões.
 * Uso restrito: apenas em transações que exigem tudo-ou-nada (ex.: criar
 * praça + 24 metas) e sempre precedido de requireRole(["admin"]).
 */
export function getDb(): Sql {
  if (!globalWithDb.__rtxDbSingleton) {
    globalWithDb.__rtxDbSingleton = postgres(process.env.SUPABASE_DB_URL!, {
      max: 1,
      prepare: false,
    });
  }
  return globalWithDb.__rtxDbSingleton;
}
