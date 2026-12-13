export async function resizeImageToDataUrl(
  file: File,
  maxDimension: number,
  quality = 0.78,
  maxChars = 220000,
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, or WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Image is too large. Please pick a photo under 12 MB.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to load image file.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let dim = maxDimension;
      let q = quality;
      let output = '';

      for (let attempt = 0; attempt < 6; attempt += 1) {
        const scale = Math.min(1, dim / Math.max(img.width, img.height, 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Unable to compress this image in your browser.'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        output = canvas.toDataURL('image/jpeg', q);
        if (output.length <= maxChars) {
          resolve(output);
          return;
        }
        q = Math.max(0.42, q - 0.1);
        dim = Math.max(160, Math.round(dim * 0.78));
      }

      if (output.length <= maxChars) {
        resolve(output);
      } else {
        reject(new Error('Photo is still too detailed after compression. Try a smaller image.'));
      }
    };
    img.onerror = () => reject(new Error('Could not process this image format.'));
    img.src = rawDataUrl;
  });
}
