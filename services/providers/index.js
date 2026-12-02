import "server-only";
import { env } from "@/lib/env";
import { PROVIDER_CATALOGUE, getProviderDefinition } from "@/lib/providers/catalogue";
import { sandboxAdapter } from "./sandbox.adapter";

/**
 * Provider registry. An adapter implements:
 *
 *   verify({ transactionReference, expectedAmount, currency, expectedReceiverAccount })
 *     → { kind: "FOUND", transaction: { reference, status: "COMPLETED"|"PENDING"|"FAILED"|"REVERSED",
 *                                       amount, currency, paidAt, receiverAccount, receiverName,
 *                                       payerName, evidenceRef } }
 *     | { kind: "NOT_FOUND", evidenceRef? }
 *     | { kind: "ERROR", code, message, retryable }
 *
 * Any fact the provider does not return must be null — the evaluator treats
 * missing facts as "unavailable", never as a match.
 *
 * Live adapters are added here once a provider authorises the integration;
 * credentials belong in environment variables / a secrets manager, never in code.
 */
const ADAPTERS = { sandbox: sandboxAdapter };
const testOverrides = {};

export function isSandboxEnabled() {
  if (env.ENABLE_SANDBOX_PROVIDER) return env.ENABLE_SANDBOX_PROVIDER === "true";
  return env.APP_ENV !== "production";
}

function isAvailable(definition) {
  if (definition.availability === "sandbox") return isSandboxEnabled();
  if (definition.availability === "live")
    return Boolean(ADAPTERS[definition.code] || testOverrides[definition.code]);
  return false;
}

/** Catalogue with an `available` flag, safe to pass to client components. */
export function listProviders() {
  return PROVIDER_CATALOGUE.map((p) => ({ ...p, available: isAvailable(p) }));
}

export function listAvailableProviders() {
  return listProviders().filter((p) => p.available);
}

export function getAvailableProvider(code) {
  const definition = getProviderDefinition(code);
  return definition && isAvailable(definition) ? definition : null;
}

/** Calls the provider with a timeout. Never throws: failures become ERROR results. */
export async function callProvider(code, request) {
  const adapter = testOverrides[code] ?? ADAPTERS[code];
  const started = performance.now();
  if (!adapter) {
    return {
      result: {
        kind: "ERROR",
        code: "NO_ADAPTER",
        message: "Provider integration unavailable",
        retryable: false,
      },
      latencyMs: 0,
    };
  }
  let timer;
  try {
    const result = await Promise.race([
      adapter.verify(request),
      new Promise((resolve) => {
        timer = setTimeout(
          () =>
            resolve({
              kind: "ERROR",
              code: "TIMEOUT",
              message: "Provider did not respond in time",
              retryable: true,
            }),
          env.PROVIDER_TIMEOUT_MS,
        );
      }),
    ]);
    return { result, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    console.error(`[provider:${code}] adapter error:`, error.message);
    return {
      result: {
        kind: "ERROR",
        code: "ADAPTER_EXCEPTION",
        message: "Provider returned an unexpected error",
        retryable: true,
      },
      latencyMs: Math.round(performance.now() - started),
    };
  } finally {
    clearTimeout(timer);
  }
}

/** Test hook: replace an adapter (e.g. to simulate a provider changing its answer). */
export function __setProviderAdapterForTests(code, adapter) {
  if (process.env.NODE_ENV !== "test") throw new Error("test-only");
  if (adapter) testOverrides[code] = adapter;
  else delete testOverrides[code];
}
