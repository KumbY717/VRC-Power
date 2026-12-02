// Share a place or event: the phone's own share sheet when there is one, otherwise copy the text.

export async function shareText(title: string, text: string): Promise<"shared" | "copied" | "failed"> {
  const url = typeof location !== "undefined" ? location.origin : "";
  const body = url ? `${text}\n${url}` : text;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      await navigator.share({ title, text, url: url || undefined });
      return "shared";
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "failed"; // they closed the share sheet
  }
  try {
    await navigator.clipboard.writeText(body);
    return "copied";
  } catch {
    return "failed";
  }
}
