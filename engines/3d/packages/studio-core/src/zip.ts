// 零依赖 ZIP 写入器（浏览器与 Node 共用）：store + deflate-raw（CompressionStream，不可用时自动退回 store）。
// 文件名为 UTF-8，固定时间戳，同一输入 → 字节级一致产物；不支持 zip64（调用方保证 < 4GB，导出上限 20MB）。

export interface ZipInput {
  name: string;
  data: Uint8Array;
  mtime?: Date;
}

export interface ZipEntryReport {
  name: string;
  rawBytes: number;
  storedBytes: number;
  method: 'store' | 'deflate';
  crc32: number;
}

export interface ZipResult {
  bytes: Uint8Array;
  entries: ZipEntryReport[];
  compressed: boolean;
}

export const ZIP_FIXED_MTIME = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) c = CRC_TABLE[(c ^ data[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { dosDate: number; dosTime: number } {
  const year = Math.max(1980, date.getUTCFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
  const dosTime = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | Math.floor(date.getUTCSeconds() / 2);
  return { dosDate, dosTime };
}

async function tryDeflateRaw(data: Uint8Array): Promise<Uint8Array | null> {
  try {
    const CS = (globalThis as { CompressionStream?: new (format: string) => TransformStream<Uint8Array, Uint8Array> }).CompressionStream;
    if (!CS) return null;
    const cs = new CS('deflate-raw');
    const writer = cs.writable.getWriter();
    const readPromise = new Response(cs.readable as unknown as BodyInit).arrayBuffer();
    const writePromise = writer.write(data).then(() => writer.close());
    const [buf] = await Promise.all([readPromise, writePromise]);
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

class ByteSink {
  private chunks: Uint8Array[] = [];
  private size = 0;

  push(bytes: Uint8Array): void {
    this.chunks.push(bytes);
    this.size += bytes.length;
  }

  pushHeader(len: number, fill: (view: DataView, bytes: Uint8Array) => void): void {
    const buf = new Uint8Array(len);
    fill(new DataView(buf.buffer), buf);
    this.push(buf);
  }

  concat(): Uint8Array {
    const out = new Uint8Array(this.size);
    let off = 0;
    for (const c of this.chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  }
}

export async function buildZip(files: readonly ZipInput[], opts: { compress?: boolean } = {}): Promise<ZipResult> {
  const compress = opts.compress !== false;
  const encoder = new TextEncoder();
  const sink = new ByteSink();
  const central: { header: Uint8Array; name: Uint8Array }[] = [];
  const reports: ZipEntryReport[] = [];
  let offset = 0;
  let usedDeflate = false;

  for (const file of files) {
    const name = encoder.encode(file.name.replace(/\\/g, '/'));
    const raw = file.data;
    const crc = crc32(raw);
    let body = raw;
    let method: 0 | 8 = 0;
    if (compress && raw.length > 64) {
      const deflated = await tryDeflateRaw(raw);
      if (deflated && deflated.length < raw.length) {
        body = deflated;
        method = 8;
        usedDeflate = true;
      }
    }
    const { dosDate, dosTime } = dosDateTime(file.mtime ?? ZIP_FIXED_MTIME);
    const local = new Uint8Array(30);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, method, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, body.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, name.length, true);
    lv.setUint16(28, 0, true);
    sink.push(local);
    sink.push(name);
    sink.push(body);

    const centralHeader = new Uint8Array(46);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 0x031e, true); // made by unix v3.0
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, body.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, (0o100644 << 16) >>> 0, true);
    cv.setUint32(42, offset, true);
    central.push({ header: centralHeader, name });

    reports.push({ name: file.name, rawBytes: raw.length, storedBytes: body.length, method: method === 8 ? 'deflate' : 'store', crc32: crc });
    offset += local.length + name.length + body.length;
  }

  let centralSize = 0;
  for (const { header, name } of central) {
    sink.push(header);
    sink.push(name);
    centralSize += header.length + name.length;
  }
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);
  sink.push(end);
  return { bytes: sink.concat(), entries: reports, compressed: usedDeflate };
}