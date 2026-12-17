import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate, useParams } from 'react-router-dom';

import {
  createShare,
  deleteShare,
  fetchShare,
  purgeExpiredShares,
  updateShare,
} from '@client/src/api/shares';
import { getApiErrorMessage } from '@client/src/lib/api-error';
import {
  SHARE_EMPTY_CONTENT_MESSAGE,
  SHARE_ENCRYPTION_VERSION,
  type LetterContent,
  type SharePhotoInput,
} from '@shared/api.interface';

import LetterComposer from './LetterComposer';
import LetterExperience from './LetterExperience';
import ShareDialog from './ShareDialog';
import ShareManagerDialog from './ShareManagerDialog';
import ShareStatusOverlay from './ShareStatusOverlay';
import {
  LEGACY_DRAFT_ID,
  changeDraftKind,
  createDraft,
  getActiveDraft,
  loadDraftState,
  saveDraftState,
  updateDraft,
} from './draft-storage';
import {
  getLetterConvergenceName,
  letterFingerprint,
} from './letter-defaults';
import {
  adoptOrphanPhotos,
  deleteLocalPhotos,
  loadDraftPhotos,
} from './local-album';
import { generateShareKey, isValidShareKey } from './share-crypto';
import { decryptShareLetter, decryptSharePhotos } from './share-decrypt';
import { buildShareUrl, parseShareKey } from './share-link';
import {
  loadUploadCache,
  pruneUploadCache,
  removeUploadedPhotos,
  saveUploadedPhoto,
} from './share-storage';
import { uploadAlbumPhoto, uploadShareLetter } from './share-upload';
import type {
  AlbumPhoto,
  Draft,
  DraftKind,
  DraftShare,
  DraftState,
  ShareViewState,
} from './types';
import experienceHtml from './experience.html?raw';

const CLIENT_BASE_PATH = process.env.CLIENT_BASE_PATH || '/';
const EXPERIENCE_BASE = `${CLIENT_BASE_PATH.replace(/\/?$/, '/')}experience/`;

function buildExperienceDoc(
  mode: 'local' | 'share',
  activeDraftId: string,
  legacyDraftId: string,
): string {
  const withBase = experienceHtml
    .replace(
      '<html lang="zh-CN" data-mode="local">',
      `<html lang="zh-CN" data-mode="${mode}">`,
    )
    .replace(
      '<head>',
      `<head>\n    <base href="${EXPERIENCE_BASE}" />\n    <script>window.__NOEL_MODE__ = ${JSON.stringify(mode)}; window.__NOEL_ACTIVE_DRAFT_ID__ = ${JSON.stringify(activeDraftId)}; window.__NOEL_LEGACY_DRAFT_ID__ = ${JSON.stringify(legacyDraftId)};</script>`,
    );
  return withBase;
}

interface FrameMessage {
  type?: string;
  photos?: AlbumPhoto[];
  hasLetter?: boolean;
  name?: string;
  draftId?: string;
}

interface ShareActionResult {
  ok: boolean;
  message?: string;
}

async function collectShareInputs(
  photos: AlbumPhoto[],
  shareKey: string,
): Promise<SharePhotoInput[]> {
  const cache = loadUploadCache();
  const inputs: SharePhotoInput[] = [];

  for (const photo of photos) {
    let uploaded = cache[photo.id];
    if (!uploaded || uploaded.key !== shareKey) {
      uploaded = await uploadAlbumPhoto(photo, shareKey);
      saveUploadedPhoto(photo.id, uploaded);
      cache[photo.id] = uploaded;
    }
    inputs.push({
      url: uploaded.url,
      bucketId: uploaded.bucketId,
      filePath: uploaded.filePath,
    });
  }

  return inputs;
}

function errorStatus(error: unknown): number | undefined {
  return (error as { response?: { status?: number } }).response?.status;
}

const ExperiencePage = () => {
  const { code } = useParams<{ code?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const isShareView = Boolean(code);
  const shareKey = useMemo(
    () => (code ? parseShareKey(location.hash) : null),
    [code, location.hash],
  );
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [draftState, setDraftState] = useState<DraftState>(() =>
    loadDraftState(),
  );
  const [iframeReady, setIframeReady] = useState(false);
  const [albumAdopted, setAlbumAdopted] = useState(false);
  const [frameReadySeq, setFrameReadySeq] = useState(0);
  const [albumPhotos, setAlbumPhotos] = useState<AlbumPhoto[]>([]);
  const [composerOpen, setComposerOpen] = useState(false);
  const [letterReturnToShare, setLetterReturnToShare] = useState(false);
  const [letterAccepted, setLetterAccepted] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
  const [shareView, setShareView] = useState<ShareViewState>({
    status: isShareView ? 'loading' : 'idle',
  });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState('');

  const activeDraft = useMemo(() => getActiveDraft(draftState), [draftState]);
  const activeDraftId = activeDraft?.id ?? '';
  const letter = activeDraft?.letter ?? null;
  const shareRecord = activeDraft?.share ?? null;
  const shareRevoked = activeDraft?.status === 'revoked';
  const shareExpired = shareRecord
    ? new Date(shareRecord.expiresAt).getTime() <= Date.now()
    : false;

  const postToFrame = useCallback((payload: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(payload, '*');
  }, []);

  useEffect(() => {
    saveDraftState(draftState);
  }, [draftState]);

  useEffect(() => {
    purgeExpiredShares().catch(() => undefined);
  }, []);

  const albumSyncedDraftRef = useRef('');

  const experienceDoc = useMemo(
    () =>
      buildExperienceDoc(
        isShareView ? 'share' : 'local',
        isShareView ? '' : activeDraftId,
        LEGACY_DRAFT_ID,
      ),
    [activeDraftId, isShareView],
  );

  useEffect(() => {
    if (!code) return;
    if (!shareKey) {
      setShareView({ status: 'incomplete' });
      return;
    }

    let active = true;
    let objectUrls: string[] = [];
    setLetterAccepted(false);
    setShareView({ status: 'loading' });

    const load = async () => {
      try {
        const detail = await fetchShare(code);
        if (!active) return;
        if (detail.state === 'deleted') {
          setShareView({ status: 'deleted' });
          return;
        }
        if (!detail.encrypted) {
          setShareView({ status: 'legacy' });
          return;
        }

        let decrypted: AlbumPhoto[];
        try {
          decrypted = await decryptSharePhotos(detail.photos, shareKey);
        } catch {
          if (active) setShareView({ status: 'decrypt-error' });
          return;
        }
        if (!active) {
          decrypted.forEach(photo => URL.revokeObjectURL(photo.url));
          return;
        }

        let decryptedLetter: LetterContent | undefined;
        if (detail.letter) {
          try {
            decryptedLetter = await decryptShareLetter(detail.letter, shareKey);
          } catch {
            decrypted.forEach(photo => URL.revokeObjectURL(photo.url));
            if (active) {
              setShareView({
                status: 'error',
                message: '没能取回这封信，请检查网络后重试。',
              });
            }
            return;
          }
        }
        if (!active) {
          decrypted.forEach(photo => URL.revokeObjectURL(photo.url));
          return;
        }

        objectUrls = decrypted.map(photo => photo.url);
        setShareView({
          status: 'ready',
          detail: {
            code: detail.code,
            expiresAt: detail.expiresAt,
            photos: decrypted,
            letter: decryptedLetter,
          },
        });
      } catch (error) {
        if (!active) return;
        const status = errorStatus(error);
        if (status === 404) {
          setShareView({ status: 'notfound' });
          return;
        }
        if (status === 410) {
          setShareView({ status: 'expired' });
          return;
        }
        setShareView({
          status: 'error',
          message: getApiErrorMessage(error, '没能取回这封冬日来信'),
        });
      }
    };

    void load();

    return () => {
      active = false;
      objectUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [code, shareKey, reloadToken]);

  const applyAlbumPhotos = useCallback(
    (photos: AlbumPhoto[], draftId?: string) => {
      if (draftId && activeDraftId && draftId !== activeDraftId) {
        // iframe 文档还停在其他作品上：请它切到当前作品，别让这条消息被静默吃掉。
        postToFrame({ type: 'noel:set-draft', draftId: activeDraftId });
        return;
      }
      albumSyncedDraftRef.current = activeDraftId;
      setAlbumPhotos(photos);
      if (!activeDraftId) return;
      const ids = photos.map(photo => photo.id);
      setDraftState(prev => {
        const current = prev.drafts.find(draft => draft.id === activeDraftId);
        if (!current) return prev;
        const unchanged =
          current.photoIds.length === ids.length &&
          current.photoIds.every((id, index) => id === ids[index]);
        if (unchanged) return prev;
        return updateDraft(prev, activeDraftId, draft => ({
          ...draft,
          photoIds: ids,
        }));
      });
    },
    [activeDraftId, postToFrame],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as FrameMessage | null;
      if (!data || typeof data.type !== 'string') return;

      if (data.type === 'noel:bridge-ready') {
        setIframeReady(true);
        return;
      }
      if (data.type === 'noel:album-ready') {
        setIframeReady(true);
        setFrameReadySeq(seq => seq + 1);
        if (!isShareView && Array.isArray(data.photos)) {
          applyAlbumPhotos(data.photos, data.draftId);
        }
        return;
      }
      if (data.type === 'noel:album-change') {
        if (!isShareView && Array.isArray(data.photos)) {
          applyAlbumPhotos(data.photos, data.draftId);
        }
        return;
      }
      if (data.type === 'noel:open-share' && !isShareView) {
        setMessage('');
        setDialogOpen(true);
        return;
      }
      if (data.type === 'noel:open-letter' && !isShareView) {
        setLetterReturnToShare(false);
        setComposerOpen(true);
        return;
      }
      if (data.type === 'noel:write-own' && isShareView) {
        setDialogOpen(false);
        navigate('/');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [applyAlbumPhotos, isShareView, navigate]);

  const hasLegacyDraft = useMemo(
    () => draftState.drafts.some(draft => draft.id === LEGACY_DRAFT_ID),
    [draftState.drafts],
  );

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    const fallback = new Promise<void>(resolve => {
      timer = window.setTimeout(resolve, 1500);
    });
    void Promise.race([
      adoptOrphanPhotos(hasLegacyDraft ? LEGACY_DRAFT_ID : '').catch(
        () => undefined,
      ),
      fallback,
    ]).then(() => {
      window.clearTimeout(timer);
      if (!cancelled) setAlbumAdopted(true);
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [hasLegacyDraft]);

  useEffect(() => {
    if (isShareView || !iframeReady || !activeDraftId || !albumAdopted) return;
    let cancelled = false;
    postToFrame({ type: 'noel:set-draft', draftId: activeDraftId });
    if (albumSyncedDraftRef.current === activeDraftId) return;
    // iframe 已就该作品汇报过相册时不上报；否则用本地记录兜底，
    // 结果回来时 iframe 若已先同步，则丢弃这次兜底，避免回盖。
    void loadDraftPhotos(activeDraftId)
      .then(photos => {
        if (cancelled) return;
        if (albumSyncedDraftRef.current === activeDraftId) return;
        setAlbumPhotos(photos);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    activeDraftId,
    albumAdopted,
    iframeReady,
    frameReadySeq,
    isShareView,
    postToFrame,
  ]);

  useEffect(() => {
    if (!isShareView || !iframeReady) return;
    if (shareView.status === 'ready') {
      const shareLetter = shareView.detail.letter;
      postToFrame({
        type: 'noel:shared-photos',
        photos: shareView.detail.photos,
        hasLetter: Boolean(shareLetter),
      });
      if (shareLetter && letterAccepted) {
        postToFrame({
          type: 'noel:letter-start',
          name: getLetterConvergenceName(shareLetter),
        });
      }
      return;
    }
    if (shareView.status === 'idle' || shareView.status === 'loading') {
      postToFrame({ type: 'noel:share-pending' });
      return;
    }
    if (
      shareView.status === 'notfound' ||
      shareView.status === 'expired' ||
      shareView.status === 'deleted' ||
      shareView.status === 'incomplete' ||
      shareView.status === 'decrypt-error' ||
      shareView.status === 'legacy' ||
      shareView.status === 'error'
    ) {
      postToFrame({ type: 'noel:share-error' });
    }
  }, [iframeReady, isShareView, letterAccepted, postToFrame, shareView]);

  const letterOverlayOpen =
    isShareView &&
    iframeReady &&
    shareView.status === 'ready' &&
    Boolean(shareView.detail.letter) &&
    !letterAccepted;

  // 收信页盖在 iframe 上时收起 iframe 内的底部提示（如「轻触画面 · 音乐就来」），
  // 避免与宿主层的「收下」按钮叠在一起；退出或收下后恢复。
  useEffect(() => {
    if (!iframeReady) return;
    postToFrame({ type: 'noel:letter-ui', open: letterOverlayOpen });
    return () => {
      postToFrame({ type: 'noel:letter-ui', open: false });
    };
  }, [iframeReady, letterOverlayOpen, postToFrame]);

  const shareUrl = useMemo(() => {
    if (!shareRecord || !isValidShareKey(shareRecord.key)) return '';
    return buildShareUrl(shareRecord.code, shareRecord.key);
  }, [shareRecord]);

  const hasPendingChanges = useMemo(() => {
    if (!shareRecord || shareRevoked || shareExpired) return false;
    const syncedIds = shareRecord.syncedIds ?? [];
    const currentFingerprint = letter ? letterFingerprint(letter) : '';
    const nextIds = albumPhotos.map(photo => photo.id);
    const photosChanged =
      nextIds.some(id => !syncedIds.includes(id)) ||
      syncedIds.some(id => !nextIds.includes(id));
    return (
      photosChanged ||
      (shareRecord.letterFingerprint ?? '') !== currentFingerprint
    );
  }, [albumPhotos, letter, shareExpired, shareRecord, shareRevoked]);

  const overlayStatus = useMemo(() => {
    if (!isShareView) return null;
    if (shareView.status === 'ready') return iframeReady ? null : 'loading';
    if (shareView.status === 'idle' || shareView.status === 'loading') {
      return 'loading';
    }
    return shareView.status;
  }, [iframeReady, isShareView, shareView]);

  const handlePublish = useCallback(async () => {
    if (!activeDraftId) return;
    if (!albumPhotos.length && !letter) {
      setMessage(SHARE_EMPTY_CONTENT_MESSAGE);
      return;
    }
    setBusy(true);
    setMessage('');

    try {
      let existingShare =
        shareRecord &&
        !shareRevoked &&
        !shareExpired &&
        isValidShareKey(shareRecord.key)
          ? shareRecord
          : null;
      const shareKey = existingShare?.key ?? (await generateShareKey());
      const inputs = await collectShareInputs(albumPhotos, shareKey);
      const nextSyncedIds = albumPhotos.map(photo => photo.id);
      const nextFingerprint = letter ? letterFingerprint(letter) : undefined;
      const letterInput = letter
        ? await uploadShareLetter(letter, shareKey)
        : null;
      let resultShare: DraftShare | null = null;
      let updated = false;

      if (existingShare) {
        try {
          await updateShare(existingShare.code, {
            editToken: existingShare.editToken,
            encryptionVersion: SHARE_ENCRYPTION_VERSION,
            photos: inputs,
            letter: letterInput,
          });
          updated = true;
          resultShare = {
            ...existingShare,
            key: shareKey,
            photoCount: nextSyncedIds.length,
            hasLetter: Boolean(letter),
            letterFingerprint: nextFingerprint,
            syncedIds: nextSyncedIds,
          };
        } catch (error) {
          if (errorStatus(error) !== 410) throw error;
          existingShare = null;
        }
      }

      if (!existingShare) {
        const created = await createShare({
          encryptionVersion: SHARE_ENCRYPTION_VERSION,
          photos: inputs,
          ...(letterInput ? { letter: letterInput } : {}),
        });
        resultShare = {
          code: created.code,
          editToken: created.editToken,
          key: shareKey,
          createdAt: new Date().toISOString(),
          expiresAt: created.expiresAt,
          photoCount: nextSyncedIds.length,
          hasLetter: Boolean(letter),
          letterFingerprint: nextFingerprint,
          syncedIds: nextSyncedIds,
        };
      }

      if (!resultShare) throw new Error('分享链接生成失败');
      setDraftState(prev =>
        updateDraft(prev, activeDraftId, draft => ({
          ...draft,
          share: resultShare,
          status: 'active',
        })),
      );
      const keepIds = draftState.drafts.flatMap(draft => draft.photoIds);
      pruneUploadCache([...keepIds, ...nextSyncedIds]);
      setMessage(
        updated
          ? '分享内容已更新，链接和密钥都没有变。'
          : letter
            ? '这封信已经封好，复制链接发给 TA 吧。'
            : '链接已生成，复制后发给朋友吧。',
      );
    } catch (error) {
      const fallback =
        error instanceof Error ? error.message : '上传失败，请稍后重试';
      setMessage(getApiErrorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }, [
    activeDraftId,
    albumPhotos,
    draftState.drafts,
    letter,
    shareExpired,
    shareRecord,
    shareRevoked,
  ]);

  const revokeDraftShare = useCallback(
    async (draftId: string): Promise<ShareActionResult> => {
      const target = draftState.drafts.find(draft => draft.id === draftId);
      if (!target?.share || target.status === 'revoked') return { ok: true };
      try {
        await deleteShare(target.share.code, {
          editToken: target.share.editToken,
        });
      } catch (error) {
        const status = errorStatus(error);
        if (status !== 404 && status !== 410) {
          return {
            ok: false,
            message: getApiErrorMessage(error, '撤销失败，请重试。'),
          };
        }
      }
      try {
        removeUploadedPhotos(target.photoIds);
        setDraftState(prev =>
          updateDraft(prev, draftId, draft => ({
            ...draft,
            status: 'revoked',
          })),
        );
      } catch (error) {
        return {
          ok: false,
          message: getApiErrorMessage(
            error,
            '链接已撤销，本地作品状态保存失败。',
          ),
        };
      }
      return { ok: true };
    },
    [draftState.drafts],
  );

  const handleDialogDelete = useCallback(async () => {
    if (!activeDraftId) return;
    setDeleting(true);
    setMessage('');
    const result = await revokeDraftShare(activeDraftId);
    setDeleting(false);
    if (!result.ok) {
      setMessage(result.message ?? '删除失败，请重试');
      return;
    }
    setMessage('分享已删除，服务器上的照片和信已清理。重新生成会创建新链接。');
  }, [activeDraftId, revokeDraftShare]);

  const handleCopy = useCallback(async () => {
    if (!shareUrl) {
      setMessage('先生成一次分享链接，再复制完整链接。');
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setMessage('链接已复制，去发给朋友吧。');
    } catch {
      setMessage('复制失败，请手动选中链接复制。');
    }
  }, [shareUrl]);

  const handleDialogOpenChange = useCallback((open: boolean) => {
    setDialogOpen(open);
    if (open) setMessage('');
  }, []);

  const handleEmptyPublish = useCallback(() => {
    setMessage(SHARE_EMPTY_CONTENT_MESSAGE);
  }, []);

  const handleOpenComposer = useCallback(() => {
    setLetterReturnToShare(false);
    setComposerOpen(true);
  }, []);

  const handleWriteLetterFromShare = useCallback(() => {
    setDialogOpen(false);
    setLetterReturnToShare(true);
    setComposerOpen(true);
  }, []);

  const handleLetterConfirm = useCallback(
    (nextLetter: LetterContent) => {
      if (!activeDraftId) return;
      setDraftState(prev =>
        updateDraft(prev, activeDraftId, draft => ({
          ...draft,
          letter: nextLetter,
        })),
      );
      setComposerOpen(false);
      if (letterReturnToShare) {
        setLetterReturnToShare(false);
        setDialogOpen(true);
        setMessage('信件已保存在本地，点「生成分享链接」后才会加密上传。');
      }
    },
    [activeDraftId, letterReturnToShare],
  );

  const handleLetterCancel = useCallback(() => {
    setComposerOpen(false);
    if (letterReturnToShare) {
      setLetterReturnToShare(false);
      setDialogOpen(true);
    }
  }, [letterReturnToShare]);

  const handleLetterDelete = useCallback(() => {
    if (!activeDraftId) return;
    setDraftState(prev =>
      updateDraft(prev, activeDraftId, draft => ({
        ...draft,
        letter: null,
      })),
    );
    setComposerOpen(false);
    if (letterReturnToShare) {
      setLetterReturnToShare(false);
      setDialogOpen(true);
      setMessage(
        !shareRecord
          ? '信件已删除。'
          : albumPhotos.length > 0
            ? '信件已删除，点「更新分享内容」后链接里不再带信。'
            : '信件已删除；当前没有照片，暂时不能更新分享。',
      );
    }
  }, [
    activeDraftId,
    albumPhotos.length,
    letterReturnToShare,
    shareRecord,
  ]);

  const handleCreateDraft = useCallback(
    (kind: DraftKind): ShareActionResult => {
      const result = createDraft(draftState, kind);
      if (result.ok === false) return { ok: false, message: result.message };
      setDraftState(result.state);
      if (result.state.activeId !== activeDraftId) setAlbumPhotos([]);
      setMessage('');
      return { ok: true };
    },
    [activeDraftId, draftState],
  );

  const handleSwitchDraft = useCallback(
    (draftId: string) => {
      if (draftId === activeDraftId) return;
      setDraftState(prev => ({ ...prev, activeId: draftId }));
      setAlbumPhotos([]);
      setDialogOpen(false);
      setMessage('');
    },
    [activeDraftId],
  );

  const handleRenameDraft = useCallback((draftId: string, note: string) => {
    setDraftState(prev =>
      updateDraft(prev, draftId, draft => ({ ...draft, note })),
    );
  }, []);

  const handleKindChange = useCallback(
    (kind: DraftKind) => {
      const result = changeDraftKind(draftState, activeDraftId, kind);
      if (result.ok === false) {
        setMessage(result.message);
        return;
      }
      if (result.state === draftState) {
        setMessage('');
        return;
      }
      // 原地改 kind 时 activeDraftId 不变、iframe 不重建，清空后没有回填路径。
      if (result.switched) setAlbumPhotos([]);
      setDraftState(result.state);
      setMessage(
        result.switched
          ? '已切换到已有的通用作品。'
          : '分享模式已更新，生成链接后按当前模式保存。',
      );
    },
    [activeDraftId, draftState],
  );

  const handleDeleteDraft = useCallback(
    async (draftId: string): Promise<ShareActionResult> => {
      const target = draftState.drafts.find(draft => draft.id === draftId);
      if (!target) return { ok: false, message: '作品不存在。' };

      try {
        if (target.share && target.status !== 'revoked') {
          try {
            await deleteShare(target.share.code, {
              editToken: target.share.editToken,
            });
          } catch (error) {
            const status = errorStatus(error);
            if (status !== 404 && status !== 410) {
              return {
                ok: false,
                message: getApiErrorMessage(
                  error,
                  '撤销链接失败，作品未删除。',
                ),
              };
            }
          }
        }

        const remaining = draftState.drafts.filter(
          draft => draft.id !== draftId,
        );
        const referenced = new Set(remaining.flatMap(draft => draft.photoIds));
        const removable = target.photoIds.filter(
          photoId => !referenced.has(photoId),
        );
        if (removable.length) {
          try {
            await deleteLocalPhotos(removable);
          } catch {
            return { ok: false, message: '删除本地照片失败，请稍后重试。' };
          }
        }
        removeUploadedPhotos(removable);
        pruneUploadCache(remaining.flatMap(draft => draft.photoIds));

        if (draftId === activeDraftId) setAlbumPhotos([]);
        setDraftState(prev => {
          const others = prev.drafts.filter(draft => draft.id !== draftId);
          if (!others.length) {
            const empty = createDraft(
              { activeId: '', drafts: [] },
              'exclusive',
            );
            return empty.ok === false ? prev : empty.state;
          }
          return {
            activeId: prev.activeId === draftId ? others[0].id : prev.activeId,
            drafts: others,
          };
        });
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          message: getApiErrorMessage(error, '删除作品失败，请重试。'),
        };
      }
    },
    [activeDraftId, draftState.drafts],
  );

  const handleOpenManager = useCallback(() => {
    setDialogOpen(false);
    setManagerOpen(true);
  }, []);

  const loadDraftPhotosForManager = useCallback(
    (draft: Draft) => loadDraftPhotos(draft.id, draft.photoIds),
    [],
  );

  return (
    <div className="fixed inset-0 overflow-hidden bg-[var(--noel-ink)]">
      {albumAdopted ? (
        <iframe
          ref={iframeRef}
          title="冬日来信 · 极光圣诞树"
          srcDoc={experienceDoc}
          className="h-full w-full border-0"
          allow="camera; microphone; autoplay; fullscreen"
        />
      ) : null}

      {overlayStatus ? (
        <ShareStatusOverlay
          status={overlayStatus}
          message={shareView.status === 'error' ? shareView.message : undefined}
          onRetry={
            shareView.status === 'error'
              ? () => setReloadToken(value => value + 1)
              : undefined
          }
        />
      ) : null}

      {isShareView &&
      iframeReady &&
      shareView.status === 'ready' &&
      shareView.detail.letter &&
      !letterAccepted ? (
        <LetterExperience
          letter={shareView.detail.letter}
          onAccept={() => setLetterAccepted(true)}
        />
      ) : null}

      {!isShareView ? (
        <ShareDialog
          open={dialogOpen}
          onOpenChange={handleDialogOpenChange}
          photos={albumPhotos}
          letter={letter}
          shareRecord={shareRecord}
          shareUrl={shareUrl}
          draftKind={activeDraft?.kind ?? 'exclusive'}
          canChangeKind={!shareRecord}
          onKindChange={handleKindChange}
          onOpenManager={handleOpenManager}
          busy={busy}
          message={message}
          hasPendingChanges={hasPendingChanges}
          shareDeleted={shareRevoked}
          deleting={deleting}
          onPublish={() => void handlePublish()}
          onEmptyPublish={handleEmptyPublish}
          onWriteLetter={handleWriteLetterFromShare}
          onCopy={handleCopy}
          onDelete={handleDialogDelete}
        />
      ) : null}

      {!isShareView ? (
        <AnimatePresence>
          {composerOpen ? (
            <LetterComposer
              key="letter-composer"
              initialLetter={letter}
              onConfirm={handleLetterConfirm}
              onCancel={handleLetterCancel}
              onDelete={handleLetterDelete}
            />
          ) : null}
        </AnimatePresence>
      ) : null}

      {!isShareView ? (
        <ShareManagerDialog
          open={managerOpen}
          onOpenChange={setManagerOpen}
          drafts={draftState.drafts}
          activeId={activeDraftId}
          onCreate={handleCreateDraft}
          onSwitchDraft={handleSwitchDraft}
          onRename={handleRenameDraft}
          onLoadPhotos={loadDraftPhotosForManager}
          onRevoke={revokeDraftShare}
          onDeleteDraft={handleDeleteDraft}
        />
      ) : null}
    </div>
  );
};

export default ExperiencePage;
