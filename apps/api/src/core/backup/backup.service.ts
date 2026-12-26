import { mkdir, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Inject, Injectable } from '@nestjs/common';
import type { Database } from '../db/client.js';
import { DB } from '../db/db.module.js';
import { MANIFESTS, type ModuleManifest } from '../registry/manifest.js';
import { dump } from './dump.js';

export const BACKUP_DIR = Symbol('BACKUP_DIR');
/** Backup şifrəsizdir, layihə qovluğu isə OneDrive-dadır. Buluda getməsin deyə kənarda saxlanır. */
export const DEFAULT_BACKUP_DIR = process.env.BACKUP_DIR || join(process.env.LOCALAPPDATA ?? homedir(), 'AyxanERP', 'backups');
const KEEP = 8;
const OWN_FILE = /^ayxanerp-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z\.json\.gz$/;

/** Hər modulun sxemi açarı ilə eyni adlıdır. */
export const backupSchemas = (manifests: ModuleManifest[]) => ['core', ...manifests.map((m) => m.key)];

export async function saveBackup(db: Database, manifests: ModuleManifest[], dir: string): Promise<string> {
  const data = await dump(db, backupSchemas(manifests));
  await mkdir(dir, { recursive: true });
  const path = join(dir, `ayxanerp-${new Date().toISOString().replace(/[:.]/g, '-')}.json.gz`);
  // Yarımçıq yazılmış fayl backup kimi görünməsin.
  await writeFile(`${path}.tmp`, data);
  await rename(`${path}.tmp`, path);
  const old = (await readdir(dir)).filter((f) => OWN_FILE.test(f)).sort().slice(0, -KEEP);
  for (const file of old) await unlink(join(dir, file));
  return path;
}

@Injectable()
export class BackupService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(MANIFESTS) private readonly manifests: ModuleManifest[],
    @Inject(BACKUP_DIR) private readonly dir: string,
  ) {}

  save() { return saveBackup(this.db, this.manifests, this.dir); }
}
