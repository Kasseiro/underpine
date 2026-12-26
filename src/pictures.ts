const pictures = /\.(svg|webp|gif|bmp|avif|jfif|tiff?|heic|heif)$/i
/** The formats LaTeX cannot use, unlike PNG, JPEG, PDF and EPS. */
export const needsConverting = (name: string) => pictures.test(name)

/** Redraws a picture as PNG. Done once when it is added, so compiling takes no extra time. */
export async function asPng(file: File): Promise<File> {
  const url = URL.createObjectURL(/\.svg$/i.test(file.name) ? new Blob([file], { type: 'image/svg+xml' }) : file)
  try {
    const image = new Image()
    image.src = url
    await image.decode().catch(() => { throw new Error(`${file.name} was not added. This browser cannot read the format, and neither can LaTeX. Save it as PNG, JPEG or PDF first.`) })
    let { naturalWidth: width, naturalHeight: height } = image
    // Drawings have no pixels of their own, so they are made large enough to print sharply.
    if (/\.svg$/i.test(file.name)) {
      const scale = 3000 / Math.max(width, height, 1);
      [width, height] = [Math.round(width * scale), Math.round(height * scale)]
    }
    const canvas = Object.assign(document.createElement('canvas'), { width, height })
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, height)
    const png = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'))
    if (!png) throw new Error(`${file.name} was not added, because it is too large to convert. Save it as PNG, JPEG or PDF first.`)
    return new File([png], file.name.replace(pictures, '.png'), { type: 'image/png' })
  } finally { URL.revokeObjectURL(url) }
}
