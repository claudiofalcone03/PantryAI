"use client";

import type { MetricCategory, PerformanceData } from './performance-logger';
import { auth } from './firebase';

interface NetworkInformation {
  effectiveType?: string;
  downlink?: number;
}

export const isPerformanceLoggingEnabled = (): boolean => {
  if (typeof process === 'undefined') return false;
  const envVal = process.env.NEXT_PUBLIC_ENABLE_PERFORMANCE_LOGS;
  if (!envVal) return false;
  const lower = envVal.trim().toLowerCase();
  return lower === 'true' || lower === '1' || lower === 'on';
};

export const logClientPerformance = (
  category: MetricCategory,
  data: Omit<PerformanceData, 'timestamp'>
) => {
  // Se disabilitato via variabile d'ambiente, esce immediatamente con zero overhead
  if (!isPerformanceLoggingEnabled()) {
    return;
  }

  // Rilevamento delle condizioni di rete del client (supportato su Chrome)
  let networkInfo = '';
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { connection?: NetworkInformation };
    if (nav.connection) {
      const conn = nav.connection;
      const effectiveType = conn.effectiveType || 'unknown';
      const downlink = conn.downlink || 0;
      networkInfo = `Network: ${effectiveType} (${downlink}Mbps)`;
    }
  }

  // Clona il payload per evitare mutazioni in-place dell'oggetto chiamante
  const payload: Omit<PerformanceData, 'timestamp'> = {
    ...data,
    additionalInfo: networkInfo
      ? data.additionalInfo
        ? `${data.additionalInfo} | ${networkInfo}`
        : networkInfo
      : data.additionalInfo,
  };

  // Fire and forget con Bearer token best-effort
  const send = async () => {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    try {
      const user = auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignora errori recupero token per telemetria best-effort
    }

    await fetch('/api/log-performance', {
      method: 'POST',
      headers,
      body: JSON.stringify({ category, data: payload }),
      keepalive: true,
    });
  };

  send().catch(() => {});
};

export const withClientPerformanceTracking = async <T>(
  category: MetricCategory,
  name: string,
  fn: () => Promise<T>,
  getPayloadSize?: (result: T) => number
): Promise<T> => {
  if (!isPerformanceLoggingEnabled()) {
    return fn();
  }

  const start = performance.now();
  try {
    const result = await fn();
    const durationMs = performance.now() - start;
    const size = getPayloadSize ? getPayloadSize(result) : undefined;

    logClientPerformance(category, {
      name,
      durationMs,
      status: 'success',
      payloadSize: size,
    });

    return result;
  } catch (error: unknown) {
    const durationMs = performance.now() - start;
    logClientPerformance(category, {
      name,
      durationMs,
      status: 'error',
      additionalInfo: error instanceof Error ? error.message : 'Unknown error',
    });
    throw error;
  }
};
