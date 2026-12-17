import { utf8ToB64 } from "./crypto.js";

export const REPO = "kmeier0710/streator-hs-wrestling";
export const BRANCH = "main";

export function contentsUrl(path, query) {
  const base = `https://api.github.com/repos/${REPO}/contents/${path}`;
  return query ? base + "?" + query : base;
}

function authHeaders(token, accept) {
  const headers = { Accept: accept };
  if (token) headers.Authorization = "Bearer " + token;
  return headers;
}

async function fail(res) {
  let detail = "";
  try {
    const data = await res.json();
    if (data && data.message) detail = data.message;
  } catch (err) {
    detail = "";
  }
  const error = new Error(detail ? res.status + " " + detail : String(res.status));
  error.status = res.status;
  throw error;
}

export async function fetchLiveRaw(repoPath, fetchImpl = fetch) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 8000) : 0;
  try {
    const res = await fetchImpl(contentsUrl(repoPath, "ref=" + BRANCH), {
      headers: { Accept: "application/vnd.github.raw+json" },
      cache: "no-store",
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) await fail(res);
    return res.text();
  } finally {
    clearTimeout(timer);
  }
}

function localUrl(localPath) {
  const base = globalThis.document ? document.baseURI : "http://local/";
  return new URL(localPath, base).href;
}

export async function loadText(repoPath, localPath, fetchImpl = fetch) {
  try {
    return await fetchLiveRaw(repoPath, fetchImpl);
  } catch (err) {
    const res = await fetchImpl(localUrl(localPath), { cache: "no-store" });
    if (!res.ok) await fail(res);
    return res.text();
  }
}

async function readSha(repoPath, token, fetchImpl) {
  const res = await fetchImpl(contentsUrl(repoPath, "ref=" + BRANCH), {
    headers: authHeaders(token, "application/vnd.github+json"),
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) await fail(res);
  const data = await res.json();
  return data.sha || null;
}

async function writeOnce(repoPath, token, text, message, sha, fetchImpl) {
  const body = {
    message,
    content: utf8ToB64(text),
    branch: BRANCH,
  };
  if (sha) body.sha = sha;
  return fetchImpl(contentsUrl(repoPath), {
    method: "PUT",
    headers: {
      ...authHeaders(token, "application/vnd.github+json"),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}

export async function putContents({ token, path, text, message, fetchImpl = fetch }) {
  let sha = await readSha(path, token, fetchImpl);
  let res = await writeOnce(path, token, text, message, sha, fetchImpl);
  if (res.status === 409) {
    sha = await readSha(path, token, fetchImpl);
    res = await writeOnce(path, token, text, message, sha, fetchImpl);
  }
  if (!res.ok) await fail(res);
  return res.json();
}
