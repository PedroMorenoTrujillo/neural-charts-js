interface RasterPage {
  readonly image: Blob;
  readonly width: number;
  readonly height: number;
}

export function chartImagePdf(image: Blob, width: number, height: number, ratio: number): Blob {
  return chartPagesPdf([{image, width, height}], ratio);
}

/** Build a PDF from ordered JPEG pages already encoded by the browser. */
export function chartPagesPdf(pages: readonly RasterPage[], ratio: number): Blob {
  const parts: BlobPart[] = [];
  const offsets: number[] = [];
  let length = 0;
  function append(value: string | Blob): void {
    parts.push(value);
    // PDF syntax in this writer is ASCII. Blob offsets use byte counts.
    length += typeof value === 'string' ? value.length : value.size;
  }
  function object(value: string, stream?: string | Blob): void {
    offsets.push(length);
    append(`${offsets.length} 0 obj\n${value}\n`);
    if (stream !== undefined) {
      append('stream\n');
      append(stream);
      append('\nendstream\n');
    }
    append('endobj\n');
  }
  append('%PDF-1.4\n');
  append(new Blob([new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])]));
  object('<< /Type /Catalog /Pages 2 0 R >>');
  object(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => (3 + i * 3) + ' 0 R').join(' ')}] >>`);
  for (const [i, {image, width, height}] of pages.entries()) {
    const pageWidth = (width * .75 / ratio).toFixed(3);
    const pageHeight = (height * .75 / ratio).toFixed(3);
    const drawing = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Chart Do Q`;
    const start = 3 + i * 3;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Chart ${start + 2} 0 R >> >> /Contents ${start + 1} 0 R >>`);
    object(`<< /Length ${drawing.length} >>`, drawing);
    object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>`, image);
  }
  const xref = length;
  append(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`);
  for (const offset of offsets) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
  append(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, {type: 'application/pdf'});
}
