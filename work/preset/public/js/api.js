// Talks to the local server only. Every write carries X-Preset so no other
// website open in this browser can make Preset do anything.
async function call(method, url, body, headers = {}) {
  const init = { method, headers: { 'x-preset': '1', ...headers }, credentials: 'same-origin' };
  if (body instanceof Blob || body instanceof ArrayBuffer) init.body = body;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `${res.status}`);
    Object.assign(err, { status: res.status, ...data });
    throw err;
  }
  return data;
}
export const api = {
  get: url => call('GET', url),
  post: (url, body, headers) => call('POST', url, body, headers),
  put: (url, body) => call('PUT', url, body),
  patch: (url, body) => call('PATCH', url, body),
  del: url => call('DELETE', url),
};
