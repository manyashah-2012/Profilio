export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export const CERT_ACCEPT_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
export const PROJECT_MEDIA_ACCEPT_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function readFileAsBase64(
  file: File,
  allowedTypes: string[]
): Promise<{ base64: string; mime_type: string; original_filename: string }> {
  if (!allowedTypes.includes(file.type)) {
    throw new Error(
      allowedTypes.includes('application/pdf')
        ? 'Please select a PNG, JPEG, WebP image, or PDF document.'
        : 'Please select a PNG, JPEG, or WebP image.'
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error('File exceeds the 5 MB limit.');
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve({
        base64: result,
        mime_type: file.type,
        original_filename: file.name,
      });
    };
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export function isSafeUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
