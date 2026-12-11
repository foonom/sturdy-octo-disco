const HASH_KEY = "q";

/** Reads a shared problem from the URL hash (`#q=...`). */
export function readQueryFromHash(): string {
  if (typeof window === "undefined") return "";
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw) return "";
  const params = new URLSearchParams(raw);
  return params.get(HASH_KEY) ?? "";
}

export function buildShareUrl(query: string): string {
  if (typeof window === "undefined") return query;
  const url = new URL(window.location.href);
  url.hash = query ? `${HASH_KEY}=${encodeURIComponent(query)}` : "";
  return url.toString();
}

export function writeQueryToHash(query: string) {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  url.hash = query ? `${HASH_KEY}=${encodeURIComponent(query)}` : "";
  window.history.replaceState(null, "", url.toString());
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the textarea fallback */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
