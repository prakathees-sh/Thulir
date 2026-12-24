import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { env } from '../config/env.js';

let providerPromise;

/**
 * Optional provider contract: default export or `provider` must expose a
 * non-empty `name` and `analyzeImage({ imagePath })` returning
 * `{ generationLikelihood: number, reasons?: string[] }`.
 * Provider modules own their server-side credentials and network integration.
 */
export const getImageAuthenticityProvider = async () => {
  if (!env.imageAuthenticityProviderModule) return null;
  if (!providerPromise) {
    providerPromise = import(pathToFileURL(path.resolve(env.imageAuthenticityProviderModule)).href)
      .then((module) => module.default || module.provider || module)
      .then((provider) => {
        if (!provider || typeof provider.analyzeImage !== 'function' || typeof provider.name !== 'string') {
          throw new Error('Image authenticity provider does not implement the required interface.');
        }
        return provider;
      });
  }
  return providerPromise;
};

export const getImageAuthenticityProviderInfo = async () => {
  try {
    const provider = await getImageAuthenticityProvider();
    return provider ? { available: true, providerName: provider.name } : { available: false, providerName: null };
  } catch {
    return { available: false, providerName: null };
  }
};

export const analyzeWithProvider = async (provider, imagePath, timeoutMs = env.imageAuthenticityTimeoutMs) => {
  let timeout;
  try {
    const result = await Promise.race([
      provider.analyzeImage({ imagePath }),
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error('IMAGE_ANALYSIS_TIMEOUT')), timeoutMs);
      }),
    ]);
    const likelihood = Number(result?.generationLikelihood);
    if (!Number.isFinite(likelihood) || likelihood < 0 || likelihood > 1) {
      throw new Error('Image authenticity provider returned an invalid result.');
    }
    const reasons = Array.isArray(result.reasons)
      ? result.reasons.filter((reason) => typeof reason === 'string').slice(0, 12).map((reason) => reason.slice(0, 240))
      : [];
    return { generationLikelihood: likelihood, reasons };
  } finally {
    clearTimeout(timeout);
  }
};
