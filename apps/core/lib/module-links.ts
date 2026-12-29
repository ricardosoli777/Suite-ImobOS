"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_SUITE_ROOT_DOMAIN,
  resolveModuleUrl,
  type SuiteModuleItem,
  type SuiteNavigationId,
} from "@/lib/module-registry";

export const LOCAL_MODULE_URLS: Readonly<Partial<Record<SuiteNavigationId, string>>> = Object.freeze({
  studio: process.env.NEXT_PUBLIC_LOCAL_URL_STUDIO?.trim() || "http://localhost:4600/",
  ads: process.env.NEXT_PUBLIC_LOCAL_URL_ADS?.trim() || "http://localhost:3002/",
  dmflow: process.env.NEXT_PUBLIC_LOCAL_URL_DMFLOW?.trim() || "http://localhost:3003/",
  klead: process.env.NEXT_PUBLIC_LOCAL_URL_KLEAD?.trim() || "http://localhost:3001/",
  "oferta-ativa":
    process.env.NEXT_PUBLIC_LOCAL_URL_OFERTA_ATIVA?.trim() || "http://localhost:8010/",
});

export function useIsLocalhost(): boolean {
  const [isLocalhost, setIsLocalhost] = useState(false);

  useEffect(() => {
    const hostname = window.location.hostname;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      setIsLocalhost(true);
    }
  }, []);

  return isLocalhost;
}

export function resolveClientModuleHref(
  item: SuiteModuleItem,
  isLocalhost: boolean
): string {
  if (!item.subdomain) return item.path;
  if (isLocalhost) {
    return LOCAL_MODULE_URLS[item.id] ?? resolveModuleUrl(item, DEFAULT_SUITE_ROOT_DOMAIN);
  }
  return resolveModuleUrl(item, DEFAULT_SUITE_ROOT_DOMAIN);
}
