import * as FileSystem from 'expo-file-system/legacy';

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_MESSAGE = 'Unable to connect. Please check your internet connection and try again.';

const SAFE_MESSAGES = {
  400: 'Invalid request',
  401: 'Please log in again',
  403: 'You do not have permission to perform this action',
  404: 'Not found',
  408: 'The request timed out. Please try again',
  409: 'This request could not be completed because of a conflict',
  413: 'The selected file is too large',
  422: 'Some details are invalid. Please check and try again',
  429: 'Too many requests. Please try again later',
  500: GENERIC_MESSAGE,
  502: GENERIC_MESSAGE,
  503: GENERIC_MESSAGE,
  504: GENERIC_MESSAGE,
};

let logEndpoint = null;

export const configureErrorHandler = ({ endpoint } = {}) => {
  logEndpoint = endpoint || null;
};

// ==========================================
// TEXT LOG FILE (on the device)
// File: <app documents folder>/error-log.txt  (newest entries at the bottom)
// ==========================================

const LOG_FILE = `${FileSystem.documentDirectory || ''}error-log.txt`;
const MAX_LOG_CHARS = 200000; // keep the file small - oldest entries are dropped
let writeQueue = Promise.resolve();

export const getErrorLogFilePath = () => LOG_FILE;

const appendToLogFile = (text) => {
  if (!FileSystem.documentDirectory) return;

  writeQueue = writeQueue
    .then(async () => {
      let existing = '';
      const info = await FileSystem.getInfoAsync(LOG_FILE);
      if (info.exists) existing = await FileSystem.readAsStringAsync(LOG_FILE);

      let next = existing + text;
      if (next.length > MAX_LOG_CHARS) next = next.slice(next.length - MAX_LOG_CHARS);

      await FileSystem.writeAsStringAsync(LOG_FILE, next);
    })
    .catch(() => { /* logging must never break the app */ });
};

export const readErrorLog = async () => {
  try {
    const info = await FileSystem.getInfoAsync(LOG_FILE);
    return info.exists ? await FileSystem.readAsStringAsync(LOG_FILE) : '';
  } catch {
    return '';
  }
};

export const clearErrorLog = async () => {
  try {
    await FileSystem.deleteAsync(LOG_FILE, { idempotent: true });
  } catch { /* ignore */ }
};

const formatLogEntry = (details, extra) => {
  const lines = [
    `[${details.timestamp}] ERROR`,
    `source : ${details.source || '-'}`,
    `status : ${details.status ?? '-'}`,
    `request: ${details.method || '-'} ${details.url || details.endpoint || '-'}`,
    `message: ${details.message}`,
  ];
  if (extra) lines.push(`extra  : ${extra}`);
  if (details.stack) lines.push(`stack  : ${details.stack}`);
  lines.push('----------------------------------------', '');
  return lines.join('\n');
};

// ==========================================
// USER-FACING MESSAGES (only short, friendly text)
// ==========================================

const getStatus = (errorOrStatus) =>
  typeof errorOrStatus === 'number'
    ? errorOrStatus
    : errorOrStatus?.response?.status ||
      errorOrStatus?.status ||
      errorOrStatus?.statusCode ||
      null;

// Message written by our own backend for client errors (e.g. "A region with this name already exists").
const getBackendMessage = (error) => {
  const data = error?.response?.data;
  const message = data && typeof data === 'object' ? data.message : null;
  if (typeof message === 'string' && message.trim()) return message.trim();

  const validationErrors = data && typeof data === 'object' ? data.errors : null;
  if (!validationErrors || typeof validationErrors !== 'object') return null;

  const messages = Object.entries(validationErrors).flatMap(([field, errors]) => {
    const values = Array.isArray(errors) ? errors : [errors];
    return values
      .filter(value => typeof value === 'string' && value.trim())
      .map(value => `${field}: ${value.trim()}`);
  });
  return messages.length ? messages.slice(0, 3).join(' ') : null;
};

const normalizeMessage = (message) =>
  message === 'Email already registered'
    ? 'This email is already registered. Please use a different email address or log in to your existing account.'
    : message;

/**
 * Returns ONLY a short, user-friendly message - never URLs, HTTP methods,
 * "Request failed with status code ...", stack traces or database errors.
 * Server errors (5xx) and unexpected errors show: "Something went wrong. Please try again."
 */
export const getSafeErrorMessage = (errorOrStatus, fallback = GENERIC_MESSAGE) => {
  if (errorOrStatus === null || errorOrStatus === undefined) return fallback;

  if (typeof errorOrStatus === 'number') {
    return SAFE_MESSAGES[errorOrStatus] || fallback;
  }

  if (typeof errorOrStatus !== 'object') return fallback;

  // Already converted by the axios interceptor.
  if (typeof errorOrStatus.safeMessage === 'string' && errorOrStatus.safeMessage) {
    return errorOrStatus.safeMessage;
  }

  const status = getStatus(errorOrStatus);

  // Axios / HTTP errors
  if (errorOrStatus.isAxiosError || errorOrStatus.response) {
    if (!errorOrStatus.response) {
      return errorOrStatus.code === 'ECONNABORTED' || errorOrStatus.code === 'ETIMEDOUT'
        ? SAFE_MESSAGES[408]
        : NETWORK_MESSAGE;
    }
    const backendMessage = status && status < 500 ? getBackendMessage(errorOrStatus) : null;
    return normalizeMessage(backendMessage) || SAFE_MESSAGES[status] || fallback;
  }

  // Any other JavaScript Error: never show its raw text.
  if (errorOrStatus instanceof Error) return fallback;

  // Service result object: { success: false, message, statusCode }
  const message = errorOrStatus.message || errorOrStatus.data?.message || errorOrStatus.error;
  if (typeof message === 'string' && message.trim()) {
    return normalizeMessage(message.trim());
  }

  return SAFE_MESSAGES[status] || fallback;
};

// ==========================================
// LOGGING (text file + backend log) - never shown in the UI
// ==========================================

const getRequestUrl = (error, context) => {
  const baseUrl = error?.config?.baseURL || '';
  const url = error?.config?.url || error?.url || context?.url || context?.endpoint || '';
  if (!baseUrl || /^https?:\/\//i.test(url)) return url;
  return `${baseUrl.replace(/\/$/, '')}/${String(url).replace(/^\//, '')}`;
};

const buildErrorDetails = (error, context = {}) => ({
  message: error?.message || String(error || 'Unknown error'),
  stack: error?.stack || null,
  status: error?.response?.status || error?.status || error?.statusCode || null,
  url: getRequestUrl(error, context),
  method: error?.config?.method?.toUpperCase?.() || context.method || null,
  endpoint: context.endpoint || error?.config?.url || null,
  source: context.source || null,
  timestamp: new Date().toISOString(),
});

const sendErrorToBackend = (details) => {
  if (!logEndpoint || typeof fetch !== 'function') return;

  fetch(logEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(details),
  }).catch(() => { });
};

// API / database errors are already logged by the backend, so the app never logs them.
const isApiError = (e) =>
  Boolean(
    e &&
      typeof e === 'object' &&
      (e.isAxiosError || e.response || (e.config && e.request) || e.safeMessage)
  );

// Avoid writing the same error twice in a row (e.g. global handler + error boundary).
let lastKey = '';
let lastAt = 0;
const isDuplicate = (details) => {
  const key = `${details.message}|${String(details.stack || '').slice(0, 200)}`;
  const now = Date.now();
  if (key === lastKey && now - lastAt < 3000) return true;
  lastKey = key;
  lastAt = now;
  return false;
};

const recordError = (details, extra) => {
  if (isDuplicate(details)) return;
  appendToLogFile(formatLogEntry(details, extra));
  sendErrorToBackend(details);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log('[IUEI Error]', details.message);
  }
};

const toError = (value) => (value instanceof Error ? value : new Error(String(value)));

// Used by the axios interceptor. It only converts the error into a short user-friendly
// message. API errors are NOT logged here - the backend already logs them.
export const handleError = (error) => getSafeErrorMessage(error);

/**
 * Use this in catch blocks instead of console.error:
 *   logError('Update club error:', error);
 * Logs only real JavaScript errors from the app. API / network errors are ignored.
 */
export const logError = (...args) => {
  try {
    const error = args.find((a) => a instanceof Error);
    if (!error || isApiError(error)) return;

    const label = args.filter((a) => typeof a === 'string').join(' ').trim();
    recordError(buildErrorDetails(error, { source: label || 'Caught JS error' }));
  } catch { /* logging must never break the app */ }
};

// Used by the ErrorBoundary for errors thrown while rendering a screen.
export const logComponentError = (error, componentStack) => {
  try {
    if (isApiError(error)) return;
    recordError(
      buildErrorDetails(toError(error), { source: 'React render error' }),
      componentStack ? `componentStack:${componentStack}` : ''
    );
  } catch { /* ignore */ }
};

let globalHandlersInstalled = false;

/**
 * Catches errors nobody handled - including errors thrown inside node_modules
 * libraries - and unhandled promise rejections. Call once at app start.
 */
export const installGlobalErrorHandlers = () => {
  if (globalHandlersInstalled) return;
  globalHandlersInstalled = true;

  try {
    const errorUtils = globalThis.ErrorUtils;
    if (errorUtils && typeof errorUtils.setGlobalHandler === 'function') {
      const previousHandler = errorUtils.getGlobalHandler?.();
      errorUtils.setGlobalHandler((error, isFatal) => {
        try {
          if (!isApiError(error)) {
            recordError(
              buildErrorDetails(toError(error), {
                source: isFatal ? 'Uncaught fatal JS error' : 'Uncaught JS error',
              })
            );
          }
        } catch { /* ignore */ }
        if (previousHandler) previousHandler(error, isFatal);
      });
    }
  } catch { /* ignore */ }

  try {
    const hermes = globalThis.HermesInternal;
    if (hermes && typeof hermes.enablePromiseRejectionTracker === 'function') {
      hermes.enablePromiseRejectionTracker({
        allRejections: true,
        onUnhandled: (id, error) => {
          try {
            if (!isApiError(error)) {
              recordError(buildErrorDetails(toError(error), { source: 'Unhandled promise rejection' }));
            }
          } catch { /* ignore */ }
        },
        onHandled: () => { },
      });
    }
  } catch { /* ignore */ }
};

export const toSafeServiceError = (error, context = {}) => ({
  success: false,
  message: error?.safeMessage || handleError(error),
  statusCode: error?.response?.status || error?.status || error?.statusCode || null,
});
