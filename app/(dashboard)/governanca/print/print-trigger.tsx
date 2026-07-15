"use client";

import { useEffect } from "react";

/** Dispara o diálogo de impressão do navegador assim que a página carrega. */
export function PrintTrigger() {
  useEffect(() => {
    window.print();
  }, []);
  return null;
}
