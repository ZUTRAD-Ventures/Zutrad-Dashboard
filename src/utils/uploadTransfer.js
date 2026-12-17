// NFSR-SUP-006 - upload progress, cancellation and a scan status that is separate from the transfer.
//
// fetch() cannot report upload progress or tell "bytes sent" apart from "server finished", so requests
// that carry files go through XMLHttpRequest. Requests without files keep using fetch() unchanged.
//
// Phases (what the person sees):
//   uploading -> the browser is still sending bytes            (progress bar, speed, time left)
//   scanning  -> every byte is sent; the server is verifying the file types and running the malware scan
//   done      -> the server answered (any HTTP status; see `httpStatus`)
//   failed    -> network error before an answer arrived
//   cancelled -> Cancel was pressed while still sending; the connection is closed, so the server discards partial files
//                (Cancel is not offered once the phase is "scanning": the server already has everything)
//
// No React in this file on purpose: it is unit-tested under plain Node (backend/.../tests/frontend-upload-transfer.test.mjs).

export const canCancel = (state) => state?.phase === "uploading";

export const PHASE = Object.freeze({
  IDLE: "idle", UPLOADING: "uploading", SCANNING: "scanning", DONE: "done", FAILED: "failed", CANCELLED: "cancelled",
});

export class UploadCancelledError extends Error {
  constructor() { super("Upload cancelled before it finished. Nothing was submitted."); this.name = "UploadCancelledError"; this.code = "UPLOAD_CANCELLED"; }
}

export const formatBytes = (n) => {
  if (!Number.isFinite(n) || n < 0) return "-";
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
};

export const formatDuration = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  const s = Math.max(1, Math.round(seconds));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60), r = s % 60;
  return r ? `${m} min ${r} s` : `${m} min`;
};

// Pure: progress figures from byte counts and clock readings (ms).
export const progressSnapshot = ({ loaded, total, startedAt, now }) => {
  const safeTotal = total > 0 ? total : 0;
  const done = Math.min(Math.max(loaded || 0, 0), safeTotal || Math.max(loaded || 0, 0));
  const percent = safeTotal ? Math.min(100, Math.floor((done / safeTotal) * 100)) : 0;
  const elapsed = Math.max(0, (now - startedAt) / 1000);
  const bytesPerSec = elapsed > 0.25 ? done / elapsed : 0;
  const etaSec = bytesPerSec > 0 && safeTotal ? Math.max(0, (safeTotal - done) / bytesPerSec) : null;
  return { percent, bytesPerSec, etaSec };
};

// Only requests that carry at least one file need XHR progress.
export const hasFileParts = (body) => {
  if (typeof FormData === "undefined" || !(body instanceof FormData)) return false;
  for (const value of body.values()) if (typeof value !== "string") return true;
  return false;
};

export const fileSummary = (body) => {
  let count = 0, bytes = 0;
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    for (const value of body.values()) if (typeof value !== "string") { count += 1; bytes += value.size || 0; }
  }
  return { count, bytes };
};

const INITIAL = Object.freeze({
  phase: PHASE.IDLE, loaded: 0, total: 0, percent: 0, bytesPerSec: 0, etaSec: null, startedAt: null, fileCount: 0, httpStatus: null,
});

// Observable holder the UI subscribes to. One per dialog; reused between attempts.
export const createTransfer = () => {
  let state = { ...INITIAL };
  let canceller = null;
  const subscribers = new Set();
  const set = (patch) => { state = { ...state, ...patch }; subscribers.forEach((fn) => fn(state)); };
  return {
    getState: () => state,
    subscribe: (fn) => { subscribers.add(fn); return () => subscribers.delete(fn); },
    // used by sendRequest
    _set: set,
    _attach: (fn) => { canceller = fn; },
    // used by the UI
    cancel: () => { if (canceller) canceller(); },
    reset: () => { canceller = null; set({ ...INITIAL }); },
  };
};

// One shared holder for the Supply page: its dialogs are modal, so only one upload is ever in flight.
export const sharedTransfer = createTransfer();

const toResponse = (xhr) => {
  const text = xhr.responseText ?? "";
  return {
    ok: xhr.status >= 200 && xhr.status < 300,
    status: xhr.status,
    text: async () => text,
    json: async () => JSON.parse(text),
  };
};

// Drop-in for fetch(url, { method, headers, body }) plus `transfer`. Resolves with a Response-like object
// ({ ok, status, text(), json() }). Rejects with UploadCancelledError on cancel and Error on a network failure.
export const sendRequest = (url, { method = "GET", headers = {}, body, transfer } = {}, deps = {}) => {
  const XHR = deps.XMLHttpRequest ?? (typeof XMLHttpRequest !== "undefined" ? XMLHttpRequest : undefined);
  const now = deps.now ?? (() => Date.now());
  if (!transfer || !XHR || !hasFileParts(body)) return fetch(url, { method, headers, body });

  return new Promise((resolve, reject) => {
    const xhr = new XHR();
    const { count, bytes } = fileSummary(body);
    const startedAt = now();
    let finished = false;
    const settle = (fn) => { if (!finished) { finished = true; transfer._attach(null); fn(); } };

    transfer._set({ ...INITIAL, phase: PHASE.UPLOADING, startedAt, fileCount: count, total: bytes });
    // Cancel is only honoured while bytes are still being sent. Once the whole body has arrived the server goes on to
    // verify, scan and create the request, so aborting then would only hide an outcome that still happens.
    transfer._attach(() => { if (!finished && transfer.getState().phase === PHASE.UPLOADING) xhr.abort(); });

    xhr.open(method, url, true);
    // Never set Content-Type for FormData: the browser adds the multipart boundary itself.
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));

    const startScanning = () => {
      const total = transfer.getState().total || bytes;
      transfer._set({ phase: PHASE.SCANNING, loaded: total, percent: 100, etaSec: 0 });
    };
    xhr.upload.onprogress = (e) => {
      if (transfer.getState().phase !== PHASE.UPLOADING) return; // never fall back once scanning started
      const total = e.lengthComputable ? e.total : bytes;
      // CP024: Firefox reports 100% here but fires upload.onload only when the response starts (i.e. after the
      // server's scan), which kept "Uploading 100%" and a live Cancel button on screen during the scan.
      // A final progress event with every byte sent is therefore treated as the end of the upload.
      if (e.lengthComputable && total > 0 && e.loaded >= total) { startScanning(); return; }
      transfer._set({ phase: PHASE.UPLOADING, loaded: e.loaded, total, ...progressSnapshot({ loaded: e.loaded, total, startedAt, now: now() }) });
    };
    // Every byte has left the browser. From here the wait is the server verifying and scanning, not the network.
    // (Chromium fires this when the last byte is sent; Firefox fires it late, hence the progress check above.)
    xhr.upload.onload = () => { if (transfer.getState().phase === PHASE.UPLOADING) startScanning(); };
    xhr.onload = () => settle(() => {
      transfer._set({ phase: PHASE.DONE, httpStatus: xhr.status, percent: 100 });
      resolve(toResponse(xhr));
    });
    xhr.onerror = () => settle(() => {
      transfer._set({ phase: PHASE.FAILED });
      reject(new Error("The connection was lost while sending. Nothing was submitted; please try again."));
    });
    xhr.onabort = () => settle(() => {
      transfer._set({ phase: PHASE.CANCELLED });
      reject(new UploadCancelledError());
    });
    xhr.send(body);
  });
};
