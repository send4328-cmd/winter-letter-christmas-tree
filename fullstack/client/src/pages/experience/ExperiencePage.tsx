import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SHARE_ENCRYPTION_VERSION,
  type SharePhotoInput,
} from '@shared/api.interface';

import ShareDialog from './ShareDialog';
import ShareStatusOverlay from './ShareStatusOverlay';
import { generateShareKey, isValidShareKey } from './share-crypto';
import { decryptSharePhotos } from './share-decrypt';
import { buildShareUrl, parseShareKey } from './share-link';
import {
  clearStoredShare,
  clearUploadCache,
  loadStoredShare,
  loadUploadCache,
  pruneUploadCache,
  saveStoredShare,
  saveUploadedPhoto,
} from './share-storage';
import { uploadAlbumPhoto } from './share-upload';
import type { AlbumPhoto, ShareViewState, StoredShare } from './types';
import experienceHtml from './experience.html?raw';

const CLIENT_BASE_PATH = process.env.CLIENT_BASE_PATH || '/';
const EXPERIENCE_BASE = `${CLIENT_BASE_PATH.replace(/\/?$/, '/')}experience/`;

function buildExperienceDoc(mode: 'local' | 'share'): string {
  const withBase = experienceHtml
    .replace(
      '<html lang="zh-CN" data-mode="local">',
      `<html lang="zh-CN" data-mode="${mode}">`,
    )
    .replace(
      '<head>',
      `<head>\n    <base href="${EXPERIENCE_BASE}" />\n    <script>window.__NOEL_MODE__ = '${mode}';</script>`,
    );
  return withBase;
}

interface FrameMessage {
  type?: string;
  photos?: AlbumPhoto[];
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

  const [iframeReady, setIframeReady] = useState(false);
  const [albumPhotos, setAlbumPhotos] = useState<AlbumPhoto[]>([]);
  const [shareView, setShareView] = useState<ShareViewState>({
    status: isShareView ? 'loading' : 'idle',
  });
  const [shareRecord, setShareRecord] = useState<StoredShare | null>(() =>
    isShareView ? null : loadStoredShare(),
  );
  const [dialogOpen, setDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [shareDeleted, setShareDeleted] = useState(false);
  const [message, setMessage] = useState('');

  const experienceDoc = useMemo(
    () => buildExperienceDoc(isShareView ? 'share' : 'local'),
    [isShareView],
  );

  const postToFrame = useCallback((payload: unknown) => {
    iframeRef.current?.contentWindow?.postMessage(payload, '*');
  }, []);

  useEffect(() => {
    purgeExpiredShares().catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!code) return;
    if (!shareKey) {
      setShareView({ status: 'incomplete' });
      return;
    }

    let active = true;
    let objectUrls: string[] = [];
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

        objectUrls = decrypted.map(photo => photo.url);
        setShareView({
          status: 'ready',
          detail: {
            code: detail.code,
            expiresAt: detail.expiresAt,
            photos: decrypted,
          },
        });
      } catch (error) {
        if (!active) return;
        const status = (error as { response?: { status?: number } }).response
          ?.status;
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
  }, [code, shareKey]);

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
        if (Array.isArray(data.photos)) setAlbumPhotos(data.photos);
        return;
      }
      if (data.type === 'noel:album-change') {
        if (Array.isArray(data.photos)) setAlbumPhotos(data.photos);
        return;
      }
      if (data.type === 'noel:open-share' && !isShareView) {
        setMessage('');
        setDialogOpen(true);
        return;
      }
      if (data.type === 'noel:write-own' && isShareView) {
        setDialogOpen(false);
        navigate('/');
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isShareView, navigate]);

  useEffect(() => {
    if (!isShareView || !iframeReady) return;
    if (shareView.status === 'ready') {
      postToFrame({
        type: 'noel:shared-photos',
        photos: shareView.detail.photos,
      });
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
  }, [iframeReady, isShareView, postToFrame, shareView]);

  const shareUrl = useMemo(() => {
    if (!shareRecord || !isValidShareKey(shareRecord.key)) return '';
    return buildShareUrl(shareRecord.code, shareRecord.key);
  }, [shareRecord]);

  const syncedIds = shareRecord?.syncedIds ?? [];
  const hasPendingChanges =
    albumPhotos.some(photo => !syncedIds.includes(photo.id)) ||
    syncedIds.some(id => !albumPhotos.some(photo => photo.id === id));

  const overlayStatus = useMemo(() => {
    if (!isShareView) return null;
    if (shareView.status === 'ready') return iframeReady ? null : 'loading';
    if (shareView.status === 'idle' || shareView.status === 'loading') {
      return 'loading';
    }
    return shareView.status;
  }, [iframeReady, isShareView, shareView]);

  const handlePublish = useCallback(async () => {
    if (!albumPhotos.length) {
      setMessage('先在页面右上角的「相册」里放几张照片吧。');
      return;
    }
    setBusy(true);
    setMessage('');

    try {
      const shareKey =
        shareRecord && isValidShareKey(shareRecord.key)
          ? shareRecord.key
          : await generateShareKey();
      const inputs = await collectShareInputs(albumPhotos, shareKey);
      const nextSyncedIds = albumPhotos.map(photo => photo.id);

      if (shareRecord) {
        try {
          await updateShare(shareRecord.code, {
            editToken: shareRecord.editToken,
            encryptionVersion: SHARE_ENCRYPTION_VERSION,
            photos: inputs,
          });
        } catch (error) {
          const status = (error as { response?: { status?: number } }).response
            ?.status;
          if (status === 410) {
            clearStoredShare();
            setShareRecord(null);
            setMessage('原来的链接已经过期了，再点一次会生成新的链接。');
            return;
          }
          throw error;
        }
        const next: StoredShare = {
          ...shareRecord,
          key: shareKey,
          syncedIds: nextSyncedIds,
        };
        saveStoredShare(next);
        setShareRecord(next);
        setShareDeleted(false);
        setMessage(
          shareRecord.key
            ? '分享内容已更新，链接没有变。'
            : '分享内容已更新，新的完整链接已生成。',
        );
      } else {
        const created = await createShare({
          encryptionVersion: SHARE_ENCRYPTION_VERSION,
          photos: inputs,
        });
        const next: StoredShare = {
          code: created.code,
          editToken: created.editToken,
          expiresAt: created.expiresAt,
          key: shareKey,
          syncedIds: nextSyncedIds,
        };
        saveStoredShare(next);
        setShareRecord(next);
        setShareDeleted(false);
        setMessage('链接已生成，复制后发给朋友吧。');
      }

      pruneUploadCache(nextSyncedIds);
    } catch (error) {
      const fallback =
        error instanceof Error ? error.message : '上传失败，请稍后重试';
      setMessage(getApiErrorMessage(error, fallback));
    } finally {
      setBusy(false);
    }
  }, [albumPhotos, shareRecord]);

  const handleDelete = useCallback(async () => {
    if (!shareRecord) return;
    setDeleting(true);
    setMessage('');
    try {
      await deleteShare(shareRecord.code, {
        editToken: shareRecord.editToken,
      });
      clearStoredShare();
      clearUploadCache();
      setShareRecord(null);
      setShareDeleted(true);
    } catch {
      setMessage('删除失败，请重试');
    } finally {
      setDeleting(false);
    }
  }, [shareRecord]);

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

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#04100c]">
      <iframe
        ref={iframeRef}
        title="冬日来信 · 极光圣诞树"
        srcDoc={experienceDoc}
        className="h-full w-full border-0"
        allow="camera; microphone; autoplay; fullscreen"
      />

      {overlayStatus ? (
        <ShareStatusOverlay
          status={overlayStatus}
          message={shareView.status === 'error' ? shareView.message : undefined}
        />
      ) : null}

      {!isShareView ? (
        <ShareDialog
          open={dialogOpen}
          onOpenChange={handleDialogOpenChange}
          photos={albumPhotos}
          shareRecord={shareRecord}
          shareUrl={shareUrl}
          busy={busy}
          message={message}
          hasPendingChanges={hasPendingChanges}
          shareDeleted={shareDeleted}
          deleting={deleting}
          onPublish={handlePublish}
          onCopy={handleCopy}
          onDelete={handleDelete}
        />
      ) : null}
    </div>
  );
};

export default ExperiencePage;
