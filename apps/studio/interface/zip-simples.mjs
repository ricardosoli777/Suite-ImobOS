// Criador ZIP mínimo (PKZIP STORE, zero dependências) para baixar carrosséis completos (.png + legenda).
// Compression method 0 (STORE) é ideal para PNGs já comprimidos e garante compatibilidade total.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Gera um buffer .zip válido a partir de [{ nome: string, dados: Buffer | Uint8Array }].
 */
export function criarZipBuffer(entries = []) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const item of entries) {
    const safeName = String(item?.nome || 'arquivo')
      .replace(/\\/g, '/')
      .replace(/^\/+/, '')
      .replace(/\.\.\//g, '');
    const nameBuf = Buffer.from(safeName, 'utf8');
    const dataBuf = Buffer.isBuffer(item?.dados) ? item.dados : Buffer.from(item?.dados || []);
    const crc = crc32(dataBuf);

    // Local File Header (30 bytes + nome)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);      // version needed
    lh.writeUInt16LE(0x0800, 6);  // UTF-8 filename flag
    lh.writeUInt16LE(0, 8);       // compression method = STORE
    lh.writeUInt16LE(0, 10);      // mod time
    lh.writeUInt16LE(0x5421, 12); // mod date (2022-01-01)
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(dataBuf.length, 18);
    lh.writeUInt32LE(dataBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);      // extra length
    locals.push(lh, nameBuf, dataBuf);

    // Central Directory Header (46 bytes + nome)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);      // version made by
    ch.writeUInt16LE(20, 6);      // version needed
    ch.writeUInt16LE(0x0800, 8);  // UTF-8 filename flag
    ch.writeUInt16LE(0, 10);      // compression method = STORE
    ch.writeUInt16LE(0, 12);      // mod time
    ch.writeUInt16LE(0x5421, 14); // mod date
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(dataBuf.length, 20);
    ch.writeUInt32LE(dataBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);      // extra length
    ch.writeUInt16LE(0, 32);      // file comment length
    ch.writeUInt16LE(0, 34);      // disk number start
    ch.writeUInt16LE(0, 36);      // internal file attributes
    ch.writeUInt32LE(0, 38);      // external file attributes
    ch.writeUInt32LE(offset, 42); // relative offset of local header
    centrals.push(ch, nameBuf);

    offset += lh.length + nameBuf.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, eocd]);
}
