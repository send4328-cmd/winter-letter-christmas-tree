import { randomBytes, randomInt } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DRIZZLE_DATABASE,
  FileService,
  type PostgresJsDatabase,
  RequestContextService,
} from '@lark-apaas/fullstack-nestjs-core';
import { asc, eq, inArray, lte } from 'drizzle-orm';

import {
  share,
  shareOrphanFile,
  sharePhoto,
  shareTombstone,
} from '@server/database/schema';
import {
  SHARE_EMPTY_CONTENT_MESSAGE,
  SHARE_MAX_PHOTOS,
  SHARE_TTL_DAYS,
  type CreateShareResponse,
  type DeleteShareResponse,
  type ShareActiveDetail,
  type ShareDetail,
  type ShareLetterInput,
  type SharePhotoInput,
} from '@shared/api.interface';
import type {
  CreateShareRequestDto,
  DeleteShareRequestDto,
  UpdateShareRequestDto,
} from './shares.dto';

const CODE_ALPHABET =
  'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const CODE_LENGTH = 5;
const SHARE_CODE_PATTERN = /^[A-Za-z0-9]{4,10}$/;
const PURGE_BATCH = 50;
const ORPHAN_FLUSH_BATCH = 20;
const TOMBSTONE_DELETED = 'deleted';
const TOMBSTONE_EXPIRED = 'expired';
type TombstoneState = typeof TOMBSTONE_DELETED | typeof TOMBSTONE_EXPIRED;
type ShareRowRef = { id: string; code: string };
interface FileRef {
  bucketId?: string;
  filePath?: string;
  fileUrl?: string;
}
interface FilePurgePlan {
  deletedKeys: string[];
  deferred: FileRef[];
  failed: Array<{ ref: FileRef; message: string }>;
}

@Injectable()
export class SharesService {
  private readonly logger = new Logger(SharesService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly fileService: FileService,
    private readonly requestContext: RequestContextService,
  ) {}

  async createShare(dto: CreateShareRequestDto): Promise<CreateShareResponse> {
    const photos = this.normalizePhotos(dto.photos);
    const letter = dto.letter ? this.normalizeLetter(dto.letter) : null;
    if (!photos.length && !letter) {
      throw new BadRequestException(SHARE_EMPTY_CONTENT_MESSAGE);
    }
    await this.flushOrphanFiles();
    await this.purgeExpired(PURGE_BATCH);

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const code = this.randomCode();
      const editToken = randomBytes(24).toString('base64url');
      const expiresAt = new Date(
        Date.now() + SHARE_TTL_DAYS * 24 * 60 * 60 * 1000,
      );

      if (await this.hasTombstone(code)) continue;

      try {
        const created = await this.db.transaction(async tx => {
          const [row] = await tx
            .insert(share)
            .values({
              code,
              editToken,
              expiresAt,
              letterUrl: letter?.url ?? null,
              letterBucketId: letter?.bucketId ?? null,
              letterFilePath: letter?.filePath ?? null,
            })
            .returning({ id: share.id, code: share.code, expiresAt: share.expiresAt });
          if (!row) throw new Error('分享创建失败');
          const inserted = photos.length
            ? await tx
                .insert(sharePhoto)
                .values(
                  photos.map((photo, index) => ({
                    shareId: row.id,
                    photoUrl: photo.url,
                    bucketId: photo.bucketId ?? null,
                    filePath: photo.filePath ?? null,
                    width: 0,
                    height: 0,
                    sortOrder: index,
                  })),
                )
                .returning({ id: sharePhoto.id })
            : [];

          return {
            code: row.code,
            expiresAt: row.expiresAt,
            editToken,
            photos: inserted.map((item, index) => ({
              id: item.id,
              url: photos[index].url,
            })),
            letter: letter ? { url: letter.url } : undefined,
          };
        });

        return {
          ...created,
          state: 'active',
          encrypted: true,
          expiresAt: created.expiresAt.toISOString(),
        };
      } catch (error) {
        if (this.isUniqueViolation(error)) continue;
        this.logger.error('创建分享失败', error);
        throw error;
      }
    }

    throw new BadRequestException('分享码生成失败，请稍后重试');
  }

  async getShare(code: string): Promise<ShareDetail> {
    const normalized = this.normalizeCode(code);
    const tombstone = await this.findTombstone(normalized);
    if (tombstone) {
      if (tombstone.state === TOMBSTONE_EXPIRED) {
        throw new GoneException('这封冬日来信已经过期了');
      }
      return { state: 'deleted', code: normalized };
    }

    const [row] = await this.db
      .select({
        id: share.id,
        code: share.code,
        expiresAt: share.expiresAt,
        letterUrl: share.letterUrl,
      })
      .from(share)
      .where(eq(share.code, normalized))
      .limit(1);

    if (!row) {
      await this.purgeExpired(10);
      throw new NotFoundException('没有找到这封冬日来信');
    }

    if (row.expiresAt.getTime() <= Date.now()) {
      await this.deleteShares(
        [{ id: row.id, code: row.code }],
        TOMBSTONE_EXPIRED,
      );
      throw new GoneException('这封冬日来信已经过期了');
    }

    const photos = await this.listPhotos([row.id]);
    const encryptedPhotos =
      photos.length > 0 &&
      photos.every(photo => photo.width === 0 && photo.height === 0);
    const encrypted = Boolean(row.letterUrl) || encryptedPhotos;

    return {
      state: 'active',
      code: row.code,
      expiresAt: row.expiresAt.toISOString(),
      encrypted,
      photos: encryptedPhotos
        ? photos.map(photo => ({ id: photo.id, url: photo.url }))
        : [],
      letter: row.letterUrl ? { url: row.letterUrl } : undefined,
    };
  }

  async updateShare(
    code: string,
    dto: UpdateShareRequestDto,
  ): Promise<ShareActiveDetail> {
    const normalized = this.normalizeCode(code);
    const photos = this.normalizePhotos(dto.photos);
    const letter = dto.letter ? this.normalizeLetter(dto.letter) : null;

    const [row] = await this.db
      .select({
        id: share.id,
        code: share.code,
        editToken: share.editToken,
        expiresAt: share.expiresAt,
        letterUrl: share.letterUrl,
        letterBucketId: share.letterBucketId,
        letterFilePath: share.letterFilePath,
      })
      .from(share)
      .where(eq(share.code, normalized))
      .limit(1);

    if (!row) throw new NotFoundException('没有找到这封冬日来信');

    if (row.expiresAt.getTime() <= Date.now()) {
      await this.deleteShares(
        [{ id: row.id, code: row.code }],
        TOMBSTONE_EXPIRED,
      );
      throw new GoneException('这封冬日来信已经过期了');
    }

    if (!this.safeEqual(row.editToken, dto.editToken)) {
      throw new ForbiddenException('无权修改这条分享');
    }

    const hasResultingLetter = Boolean(letter);
    if (!photos.length && !hasResultingLetter) {
      throw new BadRequestException(SHARE_EMPTY_CONTENT_MESSAGE);
    }

    const staleFiles = await this.db.transaction<FileRef[]>(async tx => {
      const existing = await tx
        .select({
          bucketId: sharePhoto.bucketId,
          filePath: sharePhoto.filePath,
          photoUrl: sharePhoto.photoUrl,
        })
        .from(sharePhoto)
        .where(eq(sharePhoto.shareId, row.id));

      const keep = new Set<string>();
      photos.forEach(photo => {
        this.refIdentityKeys(photo).forEach(key => keep.add(key));
      });
      const stale = existing
        .map(item =>
          this.toFileRef(item.bucketId, item.filePath, item.photoUrl),
        )
        .filter((ref): ref is FileRef => ref !== null)
        .filter(
          ref => !this.refIdentityKeys(ref).some(key => keep.has(key)),
        );

      const oldLetter = this.toFileRef(
        row.letterBucketId,
        row.letterFilePath,
        row.letterUrl,
      );
      if (
        oldLetter &&
        !this.refIdentityKeys(oldLetter).some(key => keep.has(key))
      ) {
        stale.push(oldLetter);
      }

      await tx.delete(sharePhoto).where(eq(sharePhoto.shareId, row.id));
      if (photos.length) {
        await tx.insert(sharePhoto).values(
          photos.map((photo, index) => ({
            shareId: row.id,
            photoUrl: photo.url,
            bucketId: photo.bucketId ?? null,
            filePath: photo.filePath ?? null,
            width: 0,
            height: 0,
            sortOrder: index,
          })),
        );
      }
      await tx
        .update(share)
        .set({
          updatedAt: new Date(),
          letterUrl: letter?.url ?? null,
          letterBucketId: letter?.bucketId ?? null,
          letterFilePath: letter?.filePath ?? null,
        })
        .where(eq(share.id, row.id));

      return stale;
    });

    await this.discardFiles(staleFiles);

    const updated = await this.listPhotos([row.id]);
    return {
      state: 'active',
      code: row.code,
      expiresAt: row.expiresAt.toISOString(),
      encrypted: true,
      photos: updated.map(photo => ({ id: photo.id, url: photo.url })),
      letter: letter ? { url: letter.url } : undefined,
    };
  }

  async deleteShare(
    code: string,
    dto: DeleteShareRequestDto,
  ): Promise<DeleteShareResponse> {
    const normalized = this.normalizeCode(code);
    const [row] = await this.db
      .select({
        id: share.id,
        code: share.code,
        editToken: share.editToken,
        letterUrl: share.letterUrl,
        letterBucketId: share.letterBucketId,
        letterFilePath: share.letterFilePath,
      })
      .from(share)
      .where(eq(share.code, normalized))
      .limit(1);

    if (!row) {
      const tombstone = await this.findTombstone(normalized);
      if (!tombstone) {
        throw new NotFoundException('没有找到这封冬日来信');
      }
      if (tombstone.state !== TOMBSTONE_DELETED) {
        await this.db
          .update(shareTombstone)
          .set({ state: TOMBSTONE_DELETED, updatedAt: new Date() })
          .where(eq(shareTombstone.code, normalized));
      }
      return { deleted: true };
    }

    if (!this.safeEqual(row.editToken, dto.editToken)) {
      throw new ForbiddenException('无权删除这条分享');
    }

    await this.flushOrphanFiles();

    const photoRows = await this.db
      .select({
        bucketId: sharePhoto.bucketId,
        filePath: sharePhoto.filePath,
        photoUrl: sharePhoto.photoUrl,
      })
      .from(sharePhoto)
      .where(eq(sharePhoto.shareId, row.id));
    const refs: FileRef[] = photoRows
      .map(item => this.toFileRef(item.bucketId, item.filePath, item.photoUrl))
      .filter((ref): ref is FileRef => ref !== null);
    const letterRef = this.toFileRef(
      row.letterBucketId,
      row.letterFilePath,
      row.letterUrl,
    );
    if (letterRef) refs.push(letterRef);

    const plan = await this.purgeFiles(refs);
    await this.queueOrphanFiles(plan.deferred);
    if (plan.failed.length) {
      this.logger.error(
        `分享文件删除失败：${plan.failed
          .map(item => `${this.fileRefKey(item.ref)} (${item.message})`)
          .join('; ')}`,
      );
      throw new InternalServerErrorException('分享文件删除失败，请重试');
    }

    await this.db.transaction(async tx => {
      await tx
        .insert(shareTombstone)
        .values({ code: row.code, state: TOMBSTONE_DELETED })
        .onConflictDoUpdate({
          target: shareTombstone.code,
          set: { state: TOMBSTONE_DELETED, updatedAt: new Date() },
        });
      await tx.delete(share).where(eq(share.id, row.id));
    });

    return { deleted: true };
  }

  async purgeExpired(limit = PURGE_BATCH): Promise<number> {
    await this.flushOrphanFiles();
    const expired = await this.db
      .select({ id: share.id, code: share.code })
      .from(share)
      .where(lte(share.expiresAt, new Date()))
      .limit(limit);

    if (!expired.length) return 0;
    await this.deleteShares(expired, TOMBSTONE_EXPIRED);
    return expired.length;
  }

  private async deleteShares(
    shares: ShareRowRef[],
    state: TombstoneState,
  ): Promise<void> {
    if (!shares.length) return;

    const ids = shares.map(item => item.id);
    const photos = await this.db
      .select({
        bucketId: sharePhoto.bucketId,
        filePath: sharePhoto.filePath,
        photoUrl: sharePhoto.photoUrl,
      })
      .from(sharePhoto)
      .where(inArray(sharePhoto.shareId, ids));
    const letters = await this.db
      .select({
        letterUrl: share.letterUrl,
        letterBucketId: share.letterBucketId,
        letterFilePath: share.letterFilePath,
      })
      .from(share)
      .where(inArray(share.id, ids));

    await this.db.transaction(async tx => {
      await tx
        .insert(shareTombstone)
        .values(shares.map(item => ({ code: item.code, state })))
        .onConflictDoNothing();
      await tx.delete(share).where(inArray(share.id, ids));
    });

    const refs: FileRef[] = photos
      .map(item => this.toFileRef(item.bucketId, item.filePath, item.photoUrl))
      .filter((ref): ref is FileRef => ref !== null);
    for (const letter of letters) {
      const ref = this.toFileRef(
        letter.letterBucketId,
        letter.letterFilePath,
        letter.letterUrl,
      );
      if (ref) refs.push(ref);
    }
    await this.discardFiles(refs);
  }

  /** 尽力删除一组密文对象，失败只记日志，未删掉的进入待清理队列 */
  private async discardFiles(refs: FileRef[]): Promise<void> {
    if (!refs.length) return;
    const plan = await this.purgeFiles(refs);
    const retry = [...plan.deferred, ...plan.failed.map(item => item.ref)];
    await this.queueOrphanFiles(retry);
    if (plan.failed.length) {
      this.logger.warn(
        `分享文件删除未完成，已排队重试：${plan.failed
          .map(item => `${this.fileRefKey(item.ref)} (${item.message})`)
          .join('; ')}`,
      );
    }
  }

  /**
   * 逐文件删除存储对象。
   * 平台存储的删除接口要求调用方带用户身份：匿名请求会返回 Permission denied。
   * 这类对象记入 deferred，由后续带用户身份的请求（flushOrphanFiles）继续清理。
   */
  private async purgeFiles(refs: FileRef[]): Promise<FilePurgePlan> {
    const unique = new Map<string, FileRef>();
    for (const ref of refs) {
      const key = this.fileRefKey(ref);
      if (!ref.filePath && !ref.fileUrl) continue;
      if (!unique.has(key)) unique.set(key, ref);
    }

    const plan: FilePurgePlan = { deletedKeys: [], deferred: [], failed: [] };
    for (const [key, ref] of unique) {
      const target = ref.filePath || ref.fileUrl || '';
      const scoped = ref.bucketId
        ? this.fileService.from(ref.bucketId)
        : this.fileService;
      try {
        const metadata = await scoped.getFileMetadata(target);
        if (!metadata) {
          plan.deletedKeys.push(key);
          continue;
        }
        const removed = await scoped.remove([target]);
        if (removed.length) {
          plan.deletedKeys.push(key);
          continue;
        }
        plan.failed.push({ ref, message: '存储未返回删除结果' });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error);
        if (this.isPermissionDenied(error)) {
          plan.deferred.push(ref);
          continue;
        }
        plan.failed.push({ ref, message });
      }
    }
    return plan;
  }

  /** 记录暂时删不掉的对象，等有用户身份的请求再清理 */
  private async queueOrphanFiles(refs: FileRef[]): Promise<void> {
    if (!refs.length) return;
    const values = refs
      .filter(ref => ref.filePath || ref.fileUrl)
      .map(ref => ({
        objectKey: this.fileRefKey(ref),
        bucketId: ref.bucketId ?? null,
        filePath: ref.filePath ?? null,
        fileUrl: ref.fileUrl ?? null,
      }));
    if (!values.length) return;
    for (const value of values) {
      try {
        await this.db.insert(shareOrphanFile).values(value);
      } catch (error) {
        if (this.isDuplicateKey(error)) continue;
        this.logger.warn(
          `待清理文件记录失败：${value.objectKey}`,
          error instanceof Error ? error.message : String(error),
        );
      }
    }
  }

  /** 由带用户身份的请求触发的补偿清理 */
  async flushOrphanFiles(limit = ORPHAN_FLUSH_BATCH): Promise<number> {
    if (!this.requestContext.get('userId')) return 0;

    let rows: Array<{
      id: string;
      objectKey: string;
      bucketId: string | null;
      filePath: string | null;
      fileUrl: string | null;
    }> = [];
    try {
      rows = await this.db
        .select({
          id: shareOrphanFile.id,
          objectKey: shareOrphanFile.objectKey,
          bucketId: shareOrphanFile.bucketId,
          filePath: shareOrphanFile.filePath,
          fileUrl: shareOrphanFile.fileUrl,
        })
        .from(shareOrphanFile)
        .orderBy(asc(shareOrphanFile.createdAt))
        .limit(limit);
    } catch (error) {
      this.logger.warn(
        '读取待清理文件失败',
        error instanceof Error ? error.message : String(error),
      );
      return 0;
    }

    if (!rows.length) return 0;

    const plan = await this.purgeFiles(
      rows.map(row => ({
        bucketId: row.bucketId ?? undefined,
        filePath: row.filePath ?? undefined,
        fileUrl: row.fileUrl ?? undefined,
      })),
    );
    const done = new Set(plan.deletedKeys);
    const doneIds = rows
      .filter(row => done.has(row.objectKey))
      .map(row => row.id);
    if (!doneIds.length) return 0;

    await this.db
      .delete(shareOrphanFile)
      .where(inArray(shareOrphanFile.id, doneIds));
    this.logger.log(`清理待删除文件 ${doneIds.length} 个`);
    return doneIds.length;
  }

  private fileRefKey(ref: {
    bucketId?: string;
    filePath?: string;
    fileUrl?: string;
  }): string {
    return `${ref.bucketId ?? ''}|${ref.filePath || ref.fileUrl || ''}`;
  }

  /** 同一个对象的可能写法（桶内路径 / 全路径 / 下载地址），用于判断是否仍被引用 */
  private refIdentityKeys(ref: {
    bucketId?: string;
    filePath?: string;
    fileUrl?: string;
  }): string[] {
    const bucket = ref.bucketId ?? '';
    const keys: string[] = [];
    for (const token of [ref.filePath, ref.fileUrl]) {
      if (!token) continue;
      keys.push(`${bucket}|${token}`, token);
    }
    return keys;
  }

  private toFileRef(
    bucketId: string | null,
    filePath: string | null,
    fileUrl: string | null,
  ): FileRef | null {
    if (!filePath && !fileUrl) return null;
    return {
      bucketId: bucketId ?? undefined,
      filePath: filePath ?? undefined,
      fileUrl: fileUrl ?? undefined,
    };
  }

  private isDuplicateKey(error: unknown): boolean {
    if (typeof error !== 'object' || error === null) return false;
    const record = error as { code?: unknown; message?: unknown; cause?: unknown };
    if (record.code === '23505') return true;
    const message =
      typeof record.message === 'string' ? record.message : '';
    if (/duplicate key/i.test(message)) return true;
    return record.cause ? this.isDuplicateKey(record.cause) : false;
  }

  private isPermissionDenied(error: unknown): boolean {
    let current: unknown = error;
    for (let depth = 0; depth < 5 && current; depth += 1) {
      if (typeof current === 'object' && current !== null) {
        const record = current as { message?: unknown; status?: unknown };
        const message = typeof record.message === 'string' ? record.message : '';
        if (record.status === 403) return true;
        if (/permission denied|forbidden|unauthorized/i.test(message)) {
          return true;
        }
        current = (current as { cause?: unknown }).cause;
      } else {
        return /permission denied|forbidden/i.test(String(current));
      }
    }
    return false;
  }

  private async findTombstone(
    code: string,
  ): Promise<{ state: string } | null> {
    const [row] = await this.db
      .select({ state: shareTombstone.state })
      .from(shareTombstone)
      .where(eq(shareTombstone.code, code))
      .limit(1);
    return row ?? null;
  }

  private async hasTombstone(code: string): Promise<boolean> {
    return (await this.findTombstone(code)) !== null;
  }

  private async listPhotos(shareIds: string[]): Promise<
    Array<{ id: string; url: string; width: number; height: number }>
  > {
    const rows = await this.db
      .select({
        id: sharePhoto.id,
        url: sharePhoto.photoUrl,
        width: sharePhoto.width,
        height: sharePhoto.height,
        sortOrder: sharePhoto.sortOrder,
      })
      .from(sharePhoto)
      .where(inArray(sharePhoto.shareId, shareIds))
      .orderBy(asc(sharePhoto.sortOrder));

    return rows.map(row => ({
      id: row.id,
      url: row.url,
      width: row.width,
      height: row.height,
    }));
  }

  private normalizePhotos(photos: SharePhotoInput[]): SharePhotoInput[] {
    if (photos.length > SHARE_MAX_PHOTOS) {
      throw new BadRequestException(`最多只能分享 ${SHARE_MAX_PHOTOS} 张照片`);
    }
    return photos.map(photo => {
      const url = photo.url.trim();
      if (!/^(https?:\/\/|\/)/.test(url)) {
        throw new BadRequestException('照片地址不合法');
      }
      return {
        url,
        bucketId: photo.bucketId?.trim() || undefined,
        filePath: photo.filePath?.trim() || undefined,
      };
    });
  }

  private normalizeLetter(letter: ShareLetterInput): ShareLetterInput {
    const url = letter.url.trim();
    if (!/^(https?:\/\/|\/)/.test(url)) {
      throw new BadRequestException('信件地址不合法');
    }
    return {
      url,
      bucketId: letter.bucketId?.trim() || undefined,
      filePath: letter.filePath?.trim() || undefined,
    };
  }

  private normalizeCode(code: string): string {
    const value = String(code || '').trim();
    if (!SHARE_CODE_PATTERN.test(value)) {
      throw new NotFoundException('没有找到这封冬日来信');
    }
    return value;
  }

  private randomCode(): string {
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
    }
    return code;
  }

  private safeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  private isUniqueViolation(error: unknown): boolean {
    let current: unknown = error;
    for (let depth = 0; depth < 5 && current; depth += 1) {
      if (typeof current === 'object' && current !== null) {
        const code = (current as { code?: unknown }).code;
        if (code === '23505') return true;
        current = (current as { cause?: unknown }).cause;
      } else {
        return false;
      }
    }
    return false;
  }
}
