import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Trash2 } from 'lucide-react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@client/src/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';

import { SHARE_MAX_PHOTOS } from '@shared/api.interface';
import PhotoStrip from './PhotoStrip';
import { formatExpiry } from './share-storage';
import type { AlbumPhoto, StoredShare } from './types';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: AlbumPhoto[];
  shareRecord: StoredShare | null;
  shareUrl: string;
  busy: boolean;
  message: string;
  hasPendingChanges: boolean;
  shareDeleted: boolean;
  deleting: boolean;
  onPublish: () => void;
  onCopy: () => void;
  onDelete: () => Promise<void>;
}

const ShareDialog = ({
  open,
  onOpenChange,
  photos,
  shareRecord,
  shareUrl,
  busy,
  message,
  hasPendingChanges,
  shareDeleted,
  deleting,
  onPublish,
  onCopy,
  onDelete,
}: ShareDialogProps) => {
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (shareDeleted) setConfirmOpen(false);
  }, [shareDeleted]);

  useEffect(() => {
    if (!open) setConfirmOpen(false);
  }, [open]);

  const handleConfirmDelete = async () => {
    await onDelete();
    setConfirmOpen(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="max-h-[88vh] w-[min(92vw,520px)] max-w-[min(92vw,520px)] grid-cols-1 gap-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-5 text-[#f5ead4] shadow-[0_30px_90px_rgb(0_0_0_/_0.72)] sm:max-w-[520px] sm:p-6 max-sm:max-w-[min(92vw,520px)] [&>*]:min-w-0"
          style={{ fontFamily: '"Avenir Next", "PingFang SC", sans-serif' }}
        >
          <DialogHeader className="min-w-0 gap-2 pr-7 text-left">
            <p className="text-[10px] tracking-[0.42em] text-[#f0d6a0]/60">
              WINTER LETTER
            </p>
            <DialogTitle
              className="text-2xl leading-tight font-normal text-[#f7ecd8]"
              style={{ fontFamily: '"Ma Shan Zheng", "Songti SC", serif' }}
            >
              把这棵极光圣诞树，寄给朋友
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[#f5ead4]/62">
              相册里的照片会挂上树，在浏览器里加密后生成一条链接。朋友打开链接、在本地解密后就能看到这些照片，不用再自己上传。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] tracking-[0.16em] text-[#f0d6a0]/62">
              <span>相册里的照片</span>
              <span>
                {photos.length} / {SHARE_MAX_PHOTOS}
              </span>
            </div>
            <PhotoStrip photos={photos} />
          </div>

          <p className="rounded-xl border border-[#f0d6a0]/18 bg-[#f0d6a0]/6 px-3.5 py-3 text-[11.5px] leading-relaxed text-[#f6e6c8]/72">
            照片在浏览器里加密后再上传，服务端只保存密文；解密密钥只放在分享链接的 # 后面。
            照片仅用于本页展示，7 天后自动删除。请勿上传违法或侵犯他人隐私的照片。
          </p>

          {shareDeleted ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] tracking-[0.16em] text-[#f0d6a0]/62">
                <span>分享链接</span>
                <span className="text-[#f0b5a0]/72">已删除</span>
              </div>
              <Input
                readOnly
                disabled
                value=""
                placeholder="分享已删除"
                aria-label="分享链接已删除"
                className="h-10 cursor-not-allowed border-[#f0d6a0]/15 bg-[#02100b]/60 text-[12px] text-[#f5ead4]/35 placeholder:text-[#f5ead4]/28 disabled:opacity-100"
              />
              <p
                role="status"
                className="rounded-lg border border-[#f0b5a0]/18 bg-[#f0b5a0]/6 px-3 py-2 text-[11.5px] leading-relaxed text-[#f6d8c8]/78"
              >
                分享已删除，服务器上的照片已清理。
              </p>
              <Button
                type="button"
                disabled={busy || photos.length === 0}
                onClick={onPublish}
                className="h-11 w-full rounded-xl border border-[#f0d6a0]/45 bg-[#f0d6a0] text-[13px] font-medium tracking-[0.12em] text-[#06130f] hover:bg-[#f6e0b4] disabled:opacity-45"
              >
                {busy ? '正在上传…' : '重新生成分享'}
              </Button>
              {!photos.length ? (
                <p className="text-[11px] text-[#f5ead4]/45">
                  先在页面右上角的「相册」里放几张照片，再来分享。
                </p>
              ) : null}
            </div>
          ) : shareRecord ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] tracking-[0.16em] text-[#f0d6a0]/62">
                <span>分享链接</span>
                <span>7 天后失效</span>
              </div>
              {shareUrl ? (
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                  <Input
                    readOnly
                    value={shareUrl}
                    aria-label="分享链接"
                    title={shareUrl}
                    className="h-10 w-full min-w-0 truncate border-[#f0d6a0]/22 bg-[#02100b] text-[12px] text-[#f5ead4]/85 focus-visible:ring-[#f0d6a0]/40 sm:flex-1"
                  />
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={deleting}
                      onClick={onCopy}
                      className="h-10 w-full justify-center gap-2 border-[#f0d6a0]/30 bg-transparent px-3 text-[12px] text-[#f7e6c4] hover:bg-[#f0d6a0]/10 sm:w-auto sm:shrink-0"
                    >
                      <Copy className="size-4" />
                      复制链接
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="h-10 w-full justify-center gap-2 border-[#f0d6a0]/30 bg-transparent px-3 text-[12px] text-[#f7e6c4] hover:bg-[#f0d6a0]/10 sm:w-auto sm:shrink-0"
                    >
                      <UniversalLink
                        to={shareUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="打开分享链接"
                      >
                        <ExternalLink className="size-4" />
                        打开链接
                      </UniversalLink>
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="rounded-lg border border-[#f0d6a0]/18 bg-[#f0d6a0]/6 px-3 py-2 text-[11.5px] leading-relaxed text-[#f6e6c8]/72">
                  这条旧链接没有解密密钥。点下方「重新同步分享」会生成一条带密钥的完整链接。
                </p>
              )}
              <p className="text-[11px] text-[#f5ead4]/45">
                {formatExpiry(shareRecord.expiresAt)} 失效，届时照片会一起删除。
              </p>
            </div>
          ) : null}

          {message ? (
            <p
              role="status"
              className="rounded-lg border border-[#f0d6a0]/20 bg-[#f0d6a0]/8 px-3 py-2 text-[11.5px] leading-relaxed text-[#f7e6c4]"
            >
              {message}
            </p>
          ) : null}

          {!shareDeleted ? (
            <>
              <div className="flex flex-col gap-2.5">
                <Button
                  type="button"
                  disabled={busy || deleting || photos.length === 0}
                  onClick={onPublish}
                  className="h-11 w-full rounded-xl border border-[#f0d6a0]/45 bg-[#f0d6a0] text-[13px] font-medium tracking-[0.12em] text-[#06130f] hover:bg-[#f6e0b4] disabled:opacity-45"
                >
                  {busy
                    ? '正在上传…'
                    : shareRecord
                      ? hasPendingChanges
                        ? '更新分享内容'
                        : '重新同步分享'
                      : '生成分享链接'}
                </Button>
                {shareRecord && hasPendingChanges ? (
                  <p className="text-[11px] text-[#f0d6a0]/60">
                    相册有变化，更新后链接不变。
                  </p>
                ) : null}
                {!photos.length ? (
                  <p className="text-[11px] text-[#f5ead4]/45">
                    先在页面右上角的「相册」里放几张照片，再来分享。
                  </p>
                ) : null}
              </div>

              {shareRecord ? (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy || deleting}
                    onClick={() => setConfirmOpen(true)}
                    className="h-8 px-2 text-[11px] text-[#f5ead4]/38 hover:bg-transparent hover:text-[#f0b5a0]"
                  >
                    <Trash2 className="size-3.5" />
                    {deleting ? '删除中…' : '删除分享链接'}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-5 text-[#f5ead4] shadow-[0_30px_90px_rgb(0_0_0_/_0.72)]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle
              className="text-lg font-normal text-[#f7ecd8]"
              style={{ fontFamily: '"Ma Shan Zheng", "Songti SC", serif' }}
            >
              确定删除这条分享链接？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[#f5ead4]/66">
              删除后链接立即失效，服务器上的照片会一并删除；对方再打开只会看到「已删除」，且无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={deleting}
              className="h-10 border-[#f0d6a0]/25 bg-transparent text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="h-10 border border-[#e0a08a]/40 bg-[#e0a08a]/14 text-[#f0b5a0] hover:bg-[#e0a08a]/22"
            >
              {deleting ? '删除中…' : '确认删除'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ShareDialog;
