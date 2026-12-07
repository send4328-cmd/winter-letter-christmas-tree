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
} from '@lark-apaas/fullstack-nestjs-core';
import { asc, eq, inArray, lte } from 'drizzle-orm';

import {
  share,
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
const TOMBSTONE_DELETED = 'deleted';
const TOMBSTONE_EXPIRED = 'expired';
type TombstoneState = typeof TOMBSTONE_DELETED | typeof TOMBSTONE_EXPIRED;
type ShareRowRef = { id: string; code: string };

@Injectable()
export class SharesService {
  private readonly logger = new Logger(SharesService.name);

  constructor(
    @Inject(DRIZZLE_DATABASE)
    private readonly db: PostgresJsDatabase,
    private readonly fileService: FileService,
  ) {}

  async createShare(dto: CreateShareRequestDto): Promise<CreateShareResponse> {
    const photos = this.normalizePhotos(dto.photos);
    const letter = dto.letter ? this.normalizeLetter(dto.letter) : null;
    if (!photos.length && !letter) {
      throw new BadRequestException(SHARE_EMPTY_CONTENT_MESSAGE);
    }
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
    const letterProvided = dto.letter !== undefined;
    const letter = dto.letter ? this.normalizeLetter(dto.letter) : null;

    const [row] = await this.db
      .select({
        id: share.id,
        code: share.code,
        editToken: share.editToken,
        expiresAt: share.expiresAt,
        letterUrl: share.letterUrl,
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

    const hasResultingLetter = letterProvided
      ? Boolean(letter)
      : Boolean(row.letterUrl);
    if (!photos.length && !hasResultingLetter) {
      throw new BadRequestException(SHARE_EMPTY_CONTENT_MESSAGE);
    }

    const removedPaths = await this.db.transaction(async tx => {
      const existing = await tx
        .select({
          filePath: sharePhoto.filePath,
          photoUrl: sharePhoto.photoUrl,
        })
        .from(sharePhoto)
        .where(eq(sharePhoto.shareId, row.id));

      const keep = new Set(
        photos
          .map(photo => photo.filePath || photo.url)
          .filter((value): value is string => Boolean(value)),
      );
      const stale = existing
        .map(item => item.filePath || item.photoUrl)
        .filter(value => Boolean(value) && !keep.has(value));

      if (letterProvided) {
        const oldLetterPath = row.letterFilePath || row.letterUrl;
        const nextLetterPath = letter?.filePath || letter?.url;
        if (oldLetterPath && oldLetterPath !== nextLetterPath) {
          stale.push(oldLetterPath);
        }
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
          ...(letterProvided
            ? {
                letterUrl: letter?.url ?? null,
                letterBucketId: letter?.bucketId ?? null,
                letterFilePath: letter?.filePath ?? null,
              }
            : {}),
        })
        .where(eq(share.id, row.id));

      return stale;
    });

    await this.removeFiles(removedPaths, false);

    const updated = await this.listPhotos([row.id]);
    const nextLetterUrl = letterProvided ? letter?.url : row.letterUrl;
    return {
      state: 'active',
      code: row.code,
      expiresAt: row.expiresAt.toISOString(),
      encrypted: true,
      photos: updated.map(photo => ({ id: photo.id, url: photo.url })),
      letter: nextLetterUrl ? { url: nextLetterUrl } : undefined,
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

    const photos = await this.db
      .select({
        filePath: sharePhoto.filePath,
        photoUrl: sharePhoto.photoUrl,
      })
      .from(sharePhoto)
      .where(eq(sharePhoto.shareId, row.id));
    const paths = photos
      .map(photo => photo.filePath || photo.photoUrl)
      .filter((value): value is string => Boolean(value));
    const letterPath = row.letterFilePath || row.letterUrl;
    if (letterPath) paths.push(letterPath);

    await this.removeFiles(paths, true);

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
        filePath: sharePhoto.filePath,
        photoUrl: sharePhoto.photoUrl,
      })
      .from(sharePhoto)
      .where(inArray(sharePhoto.shareId, ids));
    const letters = await this.db
      .select({
        letterUrl: share.letterUrl,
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

    const paths = photos
      .map(photo => photo.filePath || photo.photoUrl)
      .filter((value): value is string => Boolean(value));
    for (const letter of letters) {
      const path = letter.letterFilePath || letter.letterUrl;
      if (path) paths.push(path);
    }
    await this.removeFiles(paths, false);
  }

  private async removeFiles(paths: string[], strict: boolean): Promise<void> {
    const unique = Array.from(new Set(paths.filter(Boolean)));
    if (!unique.length) return;
    try {
      const existing: string[] = [];
      for (const path of unique) {
        const metadata = await this.fileService.getFileMetadata(path);
        if (metadata) existing.push(path);
      }
      if (!existing.length) return;

      const removed = await this.fileService.remove(existing);
      if (removed.length < existing.length) {
        throw new Error(
          `文件删除不完整：期望 ${existing.length} 个，实际删除 ${removed.length} 个`,
        );
      }
    } catch (error) {
      if (strict) {
        this.logger.error(
          '分享文件删除失败',
          error instanceof Error ? error.stack : String(error),
        );
        throw new InternalServerErrorException(
          '分享文件删除失败，请重试',
        );
      }
      this.logger.warn(
        `过期分享文件删除失败，共 ${unique.length} 个，等待下次清理`,
        error instanceof Error ? error.message : String(error),
      );
    }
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
