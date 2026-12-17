import { Directory, File, Paths } from 'expo-file-system';

const photoDirectory = new Directory(Paths.document, 'visit-photos');

/** Copy a picker/cache URI into app document storage so it survives restarts. */
export async function storeVisitPhoto(sourceUri: string, mimeType?: string | null): Promise<string> {
  photoDirectory.create({ idempotent: true, intermediates: true });
  const extension = extensionFor(mimeType);
  const destination = new File(photoDirectory, `visit-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`);
  await new File(sourceUri).copy(destination);
  return destination.uri;
}

export function removeStoredVisitPhoto(uri: string): void {
  const file = new File(uri);
  if (file.exists) file.delete();
}

function extensionFor(mimeType?: string | null): string {
  switch (mimeType?.toLowerCase()) {
    case 'image/png': return 'png';
    case 'image/heic': return 'heic';
    case 'image/webp': return 'webp';
    case 'image/jpeg':
    default: return 'jpg';
  }
}
