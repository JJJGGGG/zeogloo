import { File, Paths } from "expo-file-system";

export function stripFilePrefix(fileName: string) {
  const nativeFilePath = fileName.startsWith('file://') 
    ? fileName.replace('file://', '') 
    : fileName;
  
  return nativeFilePath
}

export async function downloadFileIfNotExists(fileName: string, fileUrl: string, setDownloadProgress?: (percent: number) => void, alwaysDelete?: boolean) {
  const modelFile = new File(Paths.document, fileName);

  console.log(fileUrl)

  if(modelFile.exists && alwaysDelete)
    modelFile.delete()

  if (!modelFile.exists) {
    console.log(`Downloading ${fileName} via modern Class API...`);

    // On Android, downloadFileAsync streams straight into the destination and
    // leaves a partial file behind if interrupted. Download to a temp name in
    // the same directory and only move it into place once it has completed, so
    // `modelFile.exists` always means "fully downloaded".
    const tempFile = new File(Paths.document, `${fileName}.download`);
    if (tempFile.exists)
      tempFile.delete()

    try {
      await File.downloadFileAsync(fileUrl, tempFile, {
        idempotent: true,
        onProgress: (progressEvent) => {
          if (progressEvent.totalBytes > 0) {
            const progress = (progressEvent.bytesWritten / progressEvent.totalBytes) * 100;
            setDownloadProgress?.(Math.round(progress));
          }
        }
      });
      await tempFile.move(modelFile);
    } catch (error) {
      if (tempFile.exists)
        tempFile.delete()
      throw error;
    }
    console.log('Model download completed.');
  } else {
    setDownloadProgress?.(100);
  }

  return modelFile  
}

/** Deletes the file and throws when its size differs, so a cut or swapped download is never loaded. */
export function assertFileSize(file: File, expectedBytes: number) {
  const actualBytes = file.size;
  if (actualBytes === expectedBytes) return;
  file.delete();
  throw new Error(`${file.name} has ${actualBytes} bytes, expected ${expectedBytes}.`);
}
