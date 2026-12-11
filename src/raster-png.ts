const checksumTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value;
});

function pngChunk(type: string, payload: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(payload.length + 12);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length);
  for (let i = 0; i < 4; i++) chunk[4 + i] = type.charCodeAt(i);
  chunk.set(payload, 8);
  let checksum = 0xffffffff;
  for (let i = 4; i < chunk.length - 4; i++) checksum = (checksum >>> 8) ^ checksumTable[(checksum ^ chunk[i]!) & 255]!;
  view.setUint32(chunk.length - 4, checksum ^ 0xffffffff);
  return chunk;
}

function storedZlib(input: Uint8Array): Uint8Array {
  const limit = 0xffff;
  const encoded = new Uint8Array(input.length + Math.ceil(input.length / limit) * 5 + 6);
  const view = new DataView(encoded.buffer);
  encoded[0] = 0x78;
  encoded[1] = 0x01;
  let cursor = 2, a = 1, b = 0;
  for (let offset = 0; offset < input.length; offset += limit) {
    const block = input.subarray(offset, Math.min(input.length, offset + limit));
    encoded[cursor] = +(offset + block.length === input.length);
    view.setUint16(cursor + 1, block.length, true);
    view.setUint16(cursor + 3, ~block.length & 0xffff, true);
    encoded.set(block, cursor + 5);
    cursor += block.length + 5;
    for (const byte of block) {
      a = (a + byte) % 65521;
      b = (b + a) % 65521;
    }
  }
  view.setUint32(cursor, (b << 16) | a);
  return encoded;
}

/** Lossless RGBA encoder for a bounded grid. Each row begins with a zero PNG filter byte. */
export function rasterPngUrl(width: number, height: number, scanlines: Uint8Array): string {
  const header = new Uint8Array(13);
  const dimensions = new DataView(header.buffer);
  dimensions.setUint32(0, width);
  dimensions.setUint32(4, height);
  header[8] = 8;
  header[9] = 6;
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', storedZlib(scanlines)),
    pngChunk('IEND', new Uint8Array(0)),
  ];
  let binary = '';
  for (const part of parts) {
    for (let position = 0; position < part.length; position += 8192) {
      binary += String.fromCharCode(...part.subarray(position, position + 8192));
    }
  }
  return 'data:image/png;base64,' + btoa(binary);
}
