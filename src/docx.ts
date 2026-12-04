import { inflateRawSync } from 'node:zlib';

/**
 * Lightweight zero-dependency DOCX text extractor.
 * Reads ZIP Central Directory and extracts paragraphs from word/header*.xml and word/document.xml.
 */
export function extractTextFromDocx(buffer: Buffer): string {
  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, buffer.length - 65558);
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('El archivo DOCX no tiene una cabecera ZIP válida.');
  }

  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  interface ZipEntry {
    name: string;
    compression: number;
    compressedSize: number;
    localHeaderOffset: number;
  }

  const entries: ZipEntry[] = [];
  let ptr = cdOffset;
  const cdEnd = cdOffset + cdSize;

  while (ptr < cdEnd && ptr + 46 <= buffer.length) {
    if (buffer.readUInt32LE(ptr) !== 0x02014b50) break;
    const compression = buffer.readUInt16LE(ptr + 10);
    const compressedSize = buffer.readUInt32LE(ptr + 20);
    const nameLen = buffer.readUInt16LE(ptr + 28);
    const extraLen = buffer.readUInt16LE(ptr + 30);
    const commentLen = buffer.readUInt16LE(ptr + 32);
    const localHeaderOffset = buffer.readUInt32LE(ptr + 42);
    const name = buffer.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');

    if (name === 'word/document.xml' || /^word\/header\d*\.xml$/.test(name)) {
      entries.push({ name, compression, compressedSize, localHeaderOffset });
    }
    ptr += 46 + nameLen + extraLen + commentLen;
  }

  if (entries.length === 0) {
    throw new Error('No se encontró contenido legible dentro del archivo DOCX.');
  }

  entries.sort((a, b) => (a.name.includes('header') ? -1 : 1) - (b.name.includes('header') ? -1 : 1));

  const sections: string[] = [];
  for (const entry of entries) {
    const lh = entry.localHeaderOffset;
    const lhNameLen = buffer.readUInt16LE(lh + 26);
    const lhExtraLen = buffer.readUInt16LE(lh + 28);
    const start = lh + 30 + lhNameLen + lhExtraLen;
    const raw = buffer.subarray(start, start + entry.compressedSize);

    let xml: string;
    if (entry.compression === 0) {
      xml = raw.toString('utf8');
    } else if (entry.compression === 8) {
      xml = inflateRawSync(raw).toString('utf8');
    } else {
      continue;
    }

    const paragraphs = xml
      .replace(/<w:tab\b[^>]*\/>/g, ' ')
      .replace(/<w:(?:br|cr)\b[^>]*\/>/g, '\n')
      .split(/<\/w:p>/)
      .map((chunk) => {
        const matches = [...chunk.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)];
        return matches
          .map((m) => decodeXmlEntities(m[1]))
          .join('')
          .replace(/[ \t]+/g, ' ')
          .trim();
      })
      .filter(Boolean);

    if (paragraphs.length > 0) {
      sections.push(paragraphs.join('\n'));
    }
  }

  return sections.join('\n\n').trim();
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}
