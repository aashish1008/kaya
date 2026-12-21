import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import type { KayaDB } from '../db';
import { alive } from '../repos/base';
import { validate, ValidationError, type Photo } from '../schema';
import { fail, ok, type Result } from '../../domain/result';

const INDEX = 'photos.json';

export function photoFileName(p: Photo): string {
  return `${p.date}_${p.pose}${p.flexed ? '_flexed' : ''}_${p.id}.jpg`;
}

/**
 * Photos backup: one JPEG per photo plus photos.json (the rows), stored uncompressed
 * (JPEGs don't shrink further). Null when there are no photos.
 */
export async function exportPhotosZip(db: KayaDB): Promise<Uint8Array | null> {
  const rows = (await db.photo.toArray()).filter((p) => alive(p) && p.bytes);
  if (rows.length === 0) return null;
  const files: Zippable = {
    [INDEX]: strToU8(
      JSON.stringify(rows.map((p) => ({ ...p, bytes: null, file: photoFileName(p) }))),
    ),
  };
  for (const p of rows)
    files[photoFileName(p)] = [new Uint8Array(p.bytes as ArrayBuffer), { level: 0 }];
  return zipSync(files);
}

/** Validate a photos zip completely, then add or update every photo in one transaction. */
export async function importPhotosZip(db: KayaDB, zip: Uint8Array): Promise<Result<number>> {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zip);
  } catch {
    return fail('This file is not a Kaya photos backup (not a zip).');
  }
  const index = entries[INDEX];
  if (!index) return fail('This zip has no photos.json, so it is not a Kaya photos backup.');

  let list: (Photo & { file: string })[];
  try {
    list = JSON.parse(strFromU8(index));
  } catch {
    return fail('photos.json is damaged.');
  }
  if (!Array.isArray(list)) return fail('photos.json is damaged.');

  const photos: Photo[] = [];
  for (const [i, item] of list.entries()) {
    const data = entries[item.file];
    if (!data) return fail(`Photo ${i + 1} (${item.file}) is missing from the zip.`);
    const { file: _file, ...row } = item;
    void _file;
    try {
      photos.push(validate('photo', { ...row, bytes: data.slice().buffer }));
    } catch (e) {
      return fail(
        `Photo ${i + 1}: ${e instanceof ValidationError ? e.issues.join(', ') : String(e)}`,
      );
    }
  }
  await db.photo.bulkPut(photos);
  return ok(photos.length);
}
