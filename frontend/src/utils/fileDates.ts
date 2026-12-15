export interface ExtractedFileDates {
  createdDate: string;
  modifiedDate: string;
  earliestDate: string;
}

const MAC_TO_UNIX_EPOCH_SECONDS = 2082844800; // Seconds between 1904-01-01 and 1970-01-01

export function formatLocalYmd(date: Date): string {
  const time = date.getTime();
  if (!Number.isFinite(time)) return "";
  const year = date.getFullYear();
  // Guard against uninitialized 1904/1970 placeholder timestamps in media headers
  if (year < 1990 || year > 2100) return "";
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseFlexibleDateString(raw: string): Date | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // EXIF format: "YYYY:MM:DD HH:MM:SS" or "YYYY:MM:DD"
  const exifMatch = trimmed.match(
    /^(\d{4}):(\d{2}):(\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2}))?/
  );
  if (exifMatch) {
    const [, y, m, d, hh = "12", mm = "00", ss = "00"] = exifMatch;
    const parsed = new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss)
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // ISO / RFC date strings (e.g. XMP "2025-05-12T18:30:00Z" or PNG "Creation Time")
  const ymdOnly = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdOnly) {
    const parsed = new Date(
      Number(ymdOnly[1]),
      Number(ymdOnly[2]) - 1,
      Number(ymdOnly[3]),
      12,
      0,
      0
    );
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const ms = Date.parse(trimmed);
  if (Number.isFinite(ms)) {
    return new Date(ms);
  }
  return null;
}

function parseXmpCreatedDate(xmpText: string): Date | null {
  const patterns = [
    /exif:DateTimeOriginal=["']([^"']+)["']/i,
    /<exif:DateTimeOriginal>([^<]+)<\/exif:DateTimeOriginal>/i,
    /photoshop:DateCreated=["']([^"']+)["']/i,
    /<photoshop:DateCreated>([^<]+)<\/photoshop:DateCreated>/i,
    /xmp:CreateDate=["']([^"']+)["']/i,
    /<xmp:CreateDate>([^<]+)<\/xmp:CreateDate>/i,
  ];
  for (const pattern of patterns) {
    const match = xmpText.match(pattern);
    if (match?.[1]) {
      const parsed = parseFlexibleDateString(match[1]);
      if (parsed && formatLocalYmd(parsed)) return parsed;
    }
  }
  return null;
}

function readAscii(view: DataView, offset: number, length: number): string {
  const end = Math.min(view.byteLength, offset + length);
  let out = "";
  for (let i = offset; i < end; i++) {
    const code = view.getUint8(i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

function readExifAsciiTag(
  view: DataView,
  tiffStart: number,
  entryOffset: number,
  littleEndian: boolean
): string | null {
  if (entryOffset + 12 > view.byteLength) return null;
  const type = view.getUint16(entryOffset + 2, littleEndian);
  const count = view.getUint32(entryOffset + 4, littleEndian);
  if (type !== 2 || count === 0 || count > 128) return null;

  const valueOffset =
    count <= 4
      ? entryOffset + 8
      : tiffStart + view.getUint32(entryOffset + 8, littleEndian);
  if (valueOffset < 0 || valueOffset + count > view.byteLength) return null;
  return readAscii(view, valueOffset, count);
}

function parseTiffExifDate(buffer: ArrayBuffer, startOffset = 0): Date | null {
  const view = new DataView(buffer);
  if (startOffset + 8 > view.byteLength) return null;

  const byteOrder = view.getUint16(startOffset, false);
  let littleEndian: boolean;
  if (byteOrder === 0x4949) {
    littleEndian = true;
  } else if (byteOrder === 0x4d4d) {
    littleEndian = false;
  } else {
    return null;
  }

  if (view.getUint16(startOffset + 2, littleEndian) !== 42) return null;
  const ifd0RelOffset = view.getUint32(startOffset + 4, littleEndian);
  const ifd0Offset = startOffset + ifd0RelOffset;
  if (ifd0Offset + 2 > view.byteLength) return null;

  const readIfd = (ifdOffset: number) => {
    const tags = new Map<number, number>();
    if (ifdOffset + 2 > view.byteLength) return tags;
    const count = view.getUint16(ifdOffset, littleEndian);
    for (let i = 0; i < count; i++) {
      const entryOffset = ifdOffset + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      tags.set(tag, entryOffset);
    }
    return tags;
  };

  const ifd0 = readIfd(ifd0Offset);
  const exifPtrEntry = ifd0.get(0x8769);

  if (exifPtrEntry !== undefined) {
    const exifRel = view.getUint32(exifPtrEntry + 8, littleEndian);
    const exifIfd = readIfd(startOffset + exifRel);
    // Prefer DateTimeOriginal (0x9003), then CreateDate/DateTimeDigitized (0x9004)
    for (const tagId of [0x9003, 0x9004]) {
      const entry = exifIfd.get(tagId);
      if (entry !== undefined) {
        const str = readExifAsciiTag(view, startOffset, entry, littleEndian);
        const parsed = str ? parseFlexibleDateString(str) : null;
        if (parsed && formatLocalYmd(parsed)) return parsed;
      }
    }
  }

  // Fallback to IFD0 DateTime (0x0132)
  const dateTimeEntry = ifd0.get(0x0132);
  if (dateTimeEntry !== undefined) {
    const str = readExifAsciiTag(view, startOffset, dateTimeEntry, littleEndian);
    const parsed = str ? parseFlexibleDateString(str) : null;
    if (parsed && formatLocalYmd(parsed)) return parsed;
  }

  return null;
}

async function extractJpegCreatedDate(file: File): Promise<Date | null> {
  // Scan JPEG markers up to Start of Scan (0xFFDA)
  const maxHeaderBytes = Math.min(file.size, 512 * 1024);
  const buf = await file.slice(0, maxHeaderBytes).arrayBuffer();
  const view = new DataView(buf);
  if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) return null;

  let offset = 2;
  let fallbackXmpDate: Date | null = null;

  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    while (offset < view.byteLength && view.getUint8(offset) === 0xff) {
      offset++;
    }
    if (offset >= view.byteLength) break;
    const marker = view.getUint8(offset);
    offset++;

    // End of metadata headers (SOS / EOI)
    if (marker === 0xda || marker === 0xd9) break;
    // Standalone markers without length
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

    if (offset + 2 > view.byteLength) break;
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2) break;

    const payloadStart = offset + 2;
    const payloadLength = segmentLength - 2;

    if (marker === 0xe1 && payloadStart + payloadLength <= view.byteLength) {
      const header = readAscii(view, payloadStart, 29);
      if (header === "Exif") {
        const exifDate = parseTiffExifDate(buf, payloadStart + 6);
        if (exifDate) return exifDate;
      } else if (header.startsWith("http://ns.adobe.com/xap/1.0/")) {
        const xmpText = new TextDecoder("utf-8").decode(
          new Uint8Array(buf, payloadStart + 29, Math.max(0, payloadLength - 29))
        );
        const xmpDate = parseXmpCreatedDate(xmpText);
        if (xmpDate && !fallbackXmpDate) fallbackXmpDate = xmpDate;
      }
    }

    offset += segmentLength;
  }

  return fallbackXmpDate;
}

async function extractPngCreatedDate(file: File): Promise<Date | null> {
  if (file.size < 16) return null;
  const sigBuf = await file.slice(0, 8).arrayBuffer();
  const sig = new Uint8Array(sigBuf);
  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!pngSig.every((b, idx) => sig[idx] === b)) return null;

  let offset = 8;
  let chunkCount = 0;

  while (offset + 8 <= file.size && chunkCount < 2000) {
    chunkCount++;
    const headerBuf = await file.slice(offset, offset + 8).arrayBuffer();
    const headerView = new DataView(headerBuf);
    const length = headerView.getUint32(0, false);
    const type = readAscii(headerView, 4, 4);
    const dataStart = offset + 8;

    if (type === "IEND") break;

    if ((type === "tEXt" || type === "iTXt" || type === "eXIf") && length <= 256 * 1024) {
      const dataBuf = await file.slice(dataStart, dataStart + length).arrayBuffer();

      if (type === "eXIf") {
        const exifDate = parseTiffExifDate(dataBuf, 0);
        if (exifDate) return exifDate;
      } else if (type === "tEXt") {
        const bytes = new Uint8Array(dataBuf);
        const nullIdx = bytes.indexOf(0);
        if (nullIdx > 0) {
          const keyword = new TextDecoder("latin1")
            .decode(bytes.subarray(0, nullIdx))
            .toLowerCase();
          if (keyword === "creation time" || keyword === "date:create") {
            const value = new TextDecoder("latin1").decode(bytes.subarray(nullIdx + 1));
            const parsed = parseFlexibleDateString(value);
            if (parsed && formatLocalYmd(parsed)) return parsed;
          }
        }
      } else if (type === "iTXt") {
        const bytes = new Uint8Array(dataBuf);
        const nullIdx = bytes.indexOf(0);
        if (nullIdx > 0) {
          const keyword = new TextDecoder("latin1")
            .decode(bytes.subarray(0, nullIdx))
            .toLowerCase();
          const compressionFlag = bytes[nullIdx + 1];
          if (compressionFlag === 0) {
            // Skip compressionFlag, compressionMethod, languageTag\0, translatedKeyword\0
            let pos = nullIdx + 3;
            const langEnd = bytes.indexOf(0, pos);
            if (langEnd !== -1) {
              pos = langEnd + 1;
              const transEnd = bytes.indexOf(0, pos);
              if (transEnd !== -1) {
                const text = new TextDecoder("utf-8").decode(bytes.subarray(transEnd + 1));
                if (keyword === "xml:com.adobe.xmp") {
                  const xmpDate = parseXmpCreatedDate(text);
                  if (xmpDate) return xmpDate;
                } else if (keyword === "creation time" || keyword === "date:create") {
                  const parsed = parseFlexibleDateString(text);
                  if (parsed && formatLocalYmd(parsed)) return parsed;
                }
              }
            }
          }
        }
      }
    }

    offset = dataStart + length + 4; // +4 for CRC
  }

  return null;
}

async function extractWebpCreatedDate(file: File): Promise<Date | null> {
  if (file.size < 16) return null;
  const headerBuf = await file.slice(0, 12).arrayBuffer();
  const headerView = new DataView(headerBuf);
  if (
    readAscii(headerView, 0, 4) !== "RIFF" ||
    readAscii(headerView, 8, 4) !== "WEBP"
  ) {
    return null;
  }

  let offset = 12;
  let chunkCount = 0;

  while (offset + 8 <= file.size && chunkCount < 256) {
    chunkCount++;
    const chunkHeadBuf = await file.slice(offset, offset + 8).arrayBuffer();
    const chunkHead = new DataView(chunkHeadBuf);
    const fourCC = readAscii(chunkHead, 0, 4);
    const size = chunkHead.getUint32(4, true);
    const dataStart = offset + 8;

    if ((fourCC === "EXIF" || fourCC === "XMP ") && size <= 256 * 1024) {
      const dataBuf = await file.slice(dataStart, dataStart + size).arrayBuffer();
      if (fourCC === "EXIF") {
        const view = new DataView(dataBuf);
        const tiffStart = readAscii(view, 0, 4) === "Exif" ? 6 : 0;
        const exifDate = parseTiffExifDate(dataBuf, tiffStart);
        if (exifDate) return exifDate;
      } else {
        const xmpText = new TextDecoder("utf-8").decode(new Uint8Array(dataBuf));
        const xmpDate = parseXmpCreatedDate(xmpText);
        if (xmpDate) return xmpDate;
      }
    }

    offset = dataStart + size + (size % 2);
  }

  return null;
}

async function extractIsoBmffCreatedDate(file: File): Promise<Date | null> {
  // Walk top-level MP4/MOV boxes to locate "moov" -> "mvhd" without loading full video
  let offset = 0;
  let boxCount = 0;

  while (offset + 8 <= file.size && boxCount < 128) {
    boxCount++;
    const headBuf = await file.slice(offset, offset + 16).arrayBuffer();
    const headView = new DataView(headBuf);
    let boxSize = headView.getUint32(0, false);
    const boxType = readAscii(headView, 4, 4);
    let headerLen = 8;

    if (boxSize === 1 && headView.byteLength >= 16) {
      const bigSize = headView.getBigUint64(8, false);
      boxSize = Number(bigSize);
      headerLen = 16;
    } else if (boxSize === 0) {
      boxSize = file.size - offset;
    }

    if (boxSize < headerLen || offset + boxSize > file.size + 1) break;

    if (boxType === "moov") {
      // Walk child boxes inside moov to find mvhd
      let childOffset = offset + headerLen;
      const moovEnd = Math.min(file.size, offset + boxSize);
      let childCount = 0;

      while (childOffset + 8 <= moovEnd && childCount < 128) {
        childCount++;
        const childHeadBuf = await file
          .slice(childOffset, childOffset + 16)
          .arrayBuffer();
        const childView = new DataView(childHeadBuf);
        let childSize = childView.getUint32(0, false);
        const childType = readAscii(childView, 4, 4);
        let childHeaderLen = 8;

        if (childSize === 1 && childView.byteLength >= 16) {
          childSize = Number(childView.getBigUint64(8, false));
          childHeaderLen = 16;
        } else if (childSize === 0) {
          childSize = moovEnd - childOffset;
        }

        if (childSize < childHeaderLen) break;

        if (childType === "mvhd") {
          const mvhdBuf = await file
            .slice(childOffset + childHeaderLen, childOffset + childHeaderLen + 24)
            .arrayBuffer();
          const mvhd = new DataView(mvhdBuf);
          if (mvhd.byteLength >= 12) {
            const version = mvhd.getUint8(0);
            let creationSec = 0;
            if (version === 0 && mvhd.byteLength >= 8) {
              creationSec = mvhd.getUint32(4, false);
            } else if (version === 1 && mvhd.byteLength >= 12) {
              creationSec = Number(mvhd.getBigUint64(4, false));
            }
            if (creationSec > MAC_TO_UNIX_EPOCH_SECONDS) {
              const date = new Date((creationSec - MAC_TO_UNIX_EPOCH_SECONDS) * 1000);
              if (formatLocalYmd(date)) return date;
            }
          }
          break;
        }

        childOffset += childSize;
      }
      break;
    }

    offset += boxSize;
  }

  return null;
}

async function extractEmbeddedCreatedDate(file: File): Promise<Date | null> {
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();

  try {
    if (type === "image/jpeg" || name.endsWith(".jpg") || name.endsWith(".jpeg")) {
      return await extractJpegCreatedDate(file);
    }
    if (type === "image/png" || name.endsWith(".png")) {
      return await extractPngCreatedDate(file);
    }
    if (type === "image/webp" || name.endsWith(".webp")) {
      return await extractWebpCreatedDate(file);
    }
    if (
      type === "video/mp4" ||
      type === "video/quicktime" ||
      name.endsWith(".mp4") ||
      name.endsWith(".mov") ||
      name.endsWith(".m4v")
    ) {
      return await extractIsoBmffCreatedDate(file);
    }
  } catch {
    // Gracefully fall back to file.lastModified if a file header is malformed
  }

  return null;
}

export async function extractFileDates(file: File): Promise<ExtractedFileDates> {
  const modifiedDate =
    Number.isFinite(file.lastModified) && file.lastModified > 0
      ? formatLocalYmd(new Date(file.lastModified))
      : "";

  const embeddedCreated = await extractEmbeddedCreatedDate(file);
  const createdDate = embeddedCreated ? formatLocalYmd(embeddedCreated) : "";

  const candidates = [createdDate, modifiedDate].filter(Boolean).sort();
  const earliestDate = candidates[0] || "";

  return {
    createdDate,
    modifiedDate,
    earliestDate,
  };
}
