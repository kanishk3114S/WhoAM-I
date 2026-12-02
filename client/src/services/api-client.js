import { getClientConfig, parseClientApiBaseUrl } from '../config/env.js';
import { ApiError, classifyFetchError, classifyHttpError } from './api-error.js';

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_CHARS = 65_536;

async function readBoundedJson(response) {
  const contentType = response.headers?.get?.('content-type') || '';
  if (!/application\/json/i.test(contentType)) {
    throw new ApiError({
      kind: 'invalid_response',
      code: 'INVALID_CONTENT_TYPE',
      message: 'Received an unexpected non-JSON response from the server.',
      status: response.status,
      retryable: response.status >= 500,
    });
  }

  const rawText = await response.text();
  if (rawText.length > MAX_RESPONSE_CHARS) {
    throw new ApiError({
      kind: 'invalid_response',
      code: 'RESPONSE_TOO_LARGE',
      message: 'Server response exceeded the expected size limit.',
      status: response.status,
      retryable: false,
    });
  }

  try {
    return JSON.parse(rawText);
  } catch {
    throw new ApiError({
      kind: 'invalid_response',
      code: 'INVALID_JSON_RESPONSE',
      message: 'Server returned malformed JSON.',
      status: response.status,
      retryable: response.status >= 500,
    });
  }
}

export async function postJson(
  endpointPath,
  body,
  { baseUrl, timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, fetchImpl = fetch } = {}
) {
  let resolvedBaseUrl;
  try {
    resolvedBaseUrl =
      baseUrl !== undefined
        ? parseClientApiBaseUrl(baseUrl).apiBaseUrl
        : (() => {
            const cfg = getClientConfig();
            if (!cfg.ok) {
              throw new Error(cfg.configError);
            }
            return cfg.apiBaseUrl;
          })();
  } catch (error) {
    throw new ApiError({
      kind: 'cors_or_config',
      code: 'CLIENT_CONFIG_ERROR',
      message: error.message || 'Invalid client API configuration.',
      retryable: false,
    });
  }

  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let response;
  try {
    response = await fetchImpl(`${resolvedBaseUrl}${endpointPath}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    const isOffline =
      typeof navigator !== 'undefined' && navigator.onLine === false;
    throw classifyFetchError(error, { timedOut, isOffline });
  } finally {
    clearTimeout(timeoutHandle);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }

  let parsedBody = null;
  if (!response.ok) {
    const contentType = response.headers?.get?.('content-type') || '';
    if (/application\/json/i.test(contentType)) {
      try {
        parsedBody = await readBoundedJson(response);
      } catch {
        parsedBody = null;
      }
    }
    throw classifyHttpError({
      status: response.status,
      headers: response.headers,
      body: parsedBody,
    });
  }

  parsedBody = await readBoundedJson(response);
  if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
    throw new ApiError({
      kind: 'invalid_response',
      code: 'INVALID_RESPONSE_SHAPE',
      message: 'Received an unexpected payload shape from Daily Cricket.',
      status: response.status,
      retryable: false,
    });
  }

  return parsedBody;
}
