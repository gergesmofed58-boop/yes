/**
 * Mobile-safe clipboard & file download helpers for Android Chrome, Samsung Internet,
 * and iOS Safari / standalone PWA mode.
 */

export async function copyTextMobileSafe(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy execCommand fallback
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export function triggerMobileSafeDownload(
  blobOrDataUrl: Blob | string,
  filename: string
): void {
  const isBlob = typeof blobOrDataUrl !== 'string';
  const url = isBlob ? URL.createObjectURL(blobOrDataUrl) : blobOrDataUrl;

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();

  window.setTimeout(() => {
    if (a.parentNode) {
      a.parentNode.removeChild(a);
    }
    if (isBlob) {
      URL.revokeObjectURL(url);
    }
  }, 4000);
}
