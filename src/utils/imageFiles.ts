import { ClaimPhotoAttachment } from '../types/claim';

export const ACCEPTED_IMAGE_INPUT =
  'image/*,.jpg,.jpeg,.jpe,.jfif,.png,.webp,.gif,.bmp,.dib,.svg,.avif,.heic,.heif,.tif,.tiff,.ico,.cur,.raw,.cr2,.nef,.arw,.dng';

const KNOWN_IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'jpe',
  'jfif',
  'png',
  'webp',
  'gif',
  'bmp',
  'dib',
  'svg',
  'avif',
  'heic',
  'heif',
  'tif',
  'tiff',
  'ico',
  'cur',
  'raw',
  'cr2',
  'nef',
  'arw',
  'dng',
]);

export function getFileExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return '';
  return (parts.pop() ?? '').trim().toLowerCase();
}

export function isSupportedImageFile(file: File): boolean {
  if (file.type && file.type.toLowerCase().startsWith('image/')) {
    return true;
  }
  const ext = getFileExtension(file.name);
  return KNOWN_IMAGE_EXTENSIONS.has(ext);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatImageFormatLabel(
  mimeType: string,
  extension: string,
): string {
  const extUpper = extension ? extension.toUpperCase() : '';
  if (extUpper) return extUpper;
  if (mimeType && mimeType.includes('/')) {
    const sub = mimeType.split('/')[1] ?? '';
    return sub.replace('+xml', '').toUpperCase() || 'IMAGE';
  }
  return 'IMAGE';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error(`Unable to read ${file.name}`));
      }
    };
    reader.onerror = () => reject(new Error(`Failed to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function probeImageDimensions(
  dataUrl: string,
): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => resolve({}), 1800);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve({
        width: img.naturalWidth > 0 ? img.naturalWidth : undefined,
        height: img.naturalHeight > 0 ? img.naturalHeight : undefined,
      });
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve({});
    };
    img.src = dataUrl;
  });
}

export async function processImageFiles(files: File[]): Promise<{
  accepted: ClaimPhotoAttachment[];
  rejectedNames: string[];
}> {
  const accepted: ClaimPhotoAttachment[] = [];
  const rejectedNames: string[] = [];

  for (const file of files) {
    if (!isSupportedImageFile(file)) {
      rejectedNames.push(file.name || 'unknown file');
      continue;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const dims = await probeImageDimensions(dataUrl);
      const ext =
        getFileExtension(file.name) ||
        (file.type.includes('/') ? file.type.split('/')[1].split('+')[0] : 'img');
      accepted.push({
        id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        name: file.name || `claim-photo.${ext}`,
        mimeType: file.type || `image/${ext}`,
        extension: ext,
        sizeBytes: file.size,
        dataUrl,
        width: dims.width,
        height: dims.height,
        addedAt: new Date().toISOString(),
      });
    } catch {
      rejectedNames.push(file.name || 'unreadable file');
    }
  }

  return { accepted, rejectedNames };
}
