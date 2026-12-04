// Thin wrapper around the Express API.
async function request(path, options) {
  let res;
  try {
    res = await fetch(path, options);
  } catch {
    throw new Error("Cannot reach the backend. Is it running on port 5000?");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Server error ${res.status}`);
  return data;
}

const post = (path, body) =>
  request(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  status: () => request("/api/status"),
  samples: () => request("/api/samples"),
  sample: (name) => request(`/api/samples/${encodeURIComponent(name)}`),
  analyze: (body) => post("/api/analyze", body),
  chat: (body) => post("/api/chat", body),
  history: () => request("/api/history"),
  scan: (id) => request(`/api/scans/${encodeURIComponent(id)}`),
  clearHistory: () => request("/api/history", { method: "DELETE" }),
};

export const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1]);
    r.onerror = () => reject(new Error("Could not read the file"));
    r.readAsDataURL(file);
  });
