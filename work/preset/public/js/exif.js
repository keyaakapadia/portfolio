// Just enough EXIF to find when a JPEG was taken (DateTimeOriginal),
// so photos added from this computer still sort morning to night.
export async function takenAt(file) {
  if (!/jpe?g$/i.test(file.type.split('/')[1] || file.name)) return null;
  const buf = await file.slice(0, 256 * 1024).arrayBuffer();
  const v = new DataView(buf);
  if (v.getUint16(0) !== 0xffd8) return null;
  let o = 2;
  while (o + 4 < v.byteLength) {
    const marker = v.getUint16(o), len = v.getUint16(o + 2);
    if (marker === 0xffe1 && v.getUint32(o + 4) === 0x45786966) return readTiff(v, o + 10);
    if ((marker & 0xff00) !== 0xff00) break;
    o += 2 + len;
  }
  return null;
}

function readTiff(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = p => v.getUint16(p, le), u32 = p => v.getUint32(p, le);
  const str = (p, n) => { let s = ''; for (let i = 0; i < n - 1 && p + i < v.byteLength; i++) s += String.fromCharCode(v.getUint8(p + i)); return s; };
  const ifd = (p, want) => {
    const n = u16(p);
    for (let i = 0; i < n; i++) {
      const e = p + 2 + i * 12;
      if (u16(e) === want) return e;
    }
    return null;
  };
  try {
    const ifd0 = t + u32(t + 4);
    const exifPtr = ifd(ifd0, 0x8769);
    let e = exifPtr ? ifd(t + u32(exifPtr + 8), 0x9003) : null; // DateTimeOriginal
    if (!e) e = ifd(ifd0, 0x0132); // DateTime
    if (!e) return null;
    const s = str(t + u32(e + 8), u32(e + 4)); // "2025:11:21 18:42:07"
    const m = s.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).toISOString() : null;
  } catch { return null; }
}
