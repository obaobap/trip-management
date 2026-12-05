/** 画像ファイルを指定サイズ以内に縮小して JPEG の data URL にする */
async function resize(file: Blob, maxSide: number, quality: number): Promise<string> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return canvas.toDataURL('image/jpeg', quality);
}

/** 保存用（長辺1280px・約900KB以下）とサムネイル（長辺320px）を作る */
export async function prepareImage(file: Blob): Promise<{ full: string; thumb: string }> {
  let quality = 0.82;
  let full = await resize(file, 1280, quality);
  while (full.length > 900_000 && quality > 0.4) {
    quality -= 0.12;
    full = await resize(file, 1280, quality);
  }
  const thumb = await resize(file, 320, 0.7);
  return { full, thumb };
}
