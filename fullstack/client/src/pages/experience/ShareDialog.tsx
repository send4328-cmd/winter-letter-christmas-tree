import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Settings2, Trash2 } from 'lucide-react';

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

import {
  LETTER_RECIPIENT_LABELS,
  SHARE_EMPTY_CONTENT_MESSAGE,
  SHARE_MAX_PHOTOS,
  type LetterContent,
} from '@shared/api.interface';
import PhotoStrip from './PhotoStrip';
import { formatExpiry } from './share-storage';
import type { AlbumPhoto, DraftKind, DraftShare } from './types';
import { UniversalLink } from '@lark-apaas/client-toolkit/components/UniversalLink';

interface ShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  photos: AlbumPhoto[];
  letter: LetterContent | null;
  shareRecord: DraftShare | null;
  shareUrl: string;
  draftKind: DraftKind;
  canChangeKind: boolean;
  onKindChange: (kind: DraftKind) => void;
  onOpenManager: () => void;
  busy: boolean;
  message: string;
  hasPendingChanges: boolean;
  shareDeleted: boolean;
  deleting: boolean;
  onPublish: () => void;
  onEmptyPublish: () => void;
  onWriteLetter: () => void;
  onCopy: () => void;
  onDelete: () => Promise<void>;
}

const ShareDialog = ({
  open,
  onOpenChange,
  photos,
  letter,
  shareRecord,
  shareUrl,
  draftKind,
  canChangeKind,
  onKindChange,
  onOpenManager,
  busy,
  message,
  hasPendingChanges,
  shareDeleted,
  deleting,
  onPublish,
  onEmptyPublish,
  onWriteLetter,
  onCopy,
  onDelete,
}: ShareDialogProps) => {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  useEffect(() => {
    if (shareDeleted) setConfirmOpen(false);
  }, [shareDeleted]);

  useEffect(() => {
    if (!open) {
      setConfirmOpen(false);
      setInviteOpen(false);
    }
  }, [open]);

  const canPublish = photos.length > 0 || Boolean(letter);
  const hasExistingLetter =
    Boolean(letter) ||
    Boolean(shareRecord?.letterFingerprint) ||
    Boolean(shareRecord?.hasLetter);

  useEffect(() => {
    if (hasExistingLetter) setInviteOpen(false);
  }, [hasExistingLetter]);

  const startPublish = () => {
    if (busy) return;
    if (!canPublish) {
      onEmptyPublish();
      return;
    }
    if (hasExistingLetter) {
      setInviteOpen(false);
      onPublish();
      return;
    }
    setInviteOpen(true);
  };

  const handleConfirmDelete = async () => {
    await onDelete();
    setConfirmOpen(false);
  };

  const invitePanel = inviteOpen ? (
    <div className="rounded-xl border border-[#f0d6a0]/22 bg-[#0a1d16] px-3.5 py-4">
      <p className="text-[12.5px] leading-relaxed text-[#f7e6c4]/88">
        要不要再写一封信，把这份冬日的温柔一起送给 TA？
      </p>
      {letter ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-[#f0d6a0]/55">
          已经写好一封信，会随链接一起寄出。
        </p>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          type="button"
          disabled={busy}
          onClick={onWriteLetter}
          className="h-10 rounded-xl bg-[#d9b978] text-[12.5px] text-[#04100c] hover:bg-[#e8ca8f]"
        >
          写一封信
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => {
            setInviteOpen(false);
            onPublish();
          }}
          className="h-10 rounded-xl border-[#f0d6a0]/30 bg-transparent text-[12.5px] text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
        >
          暂时不写
        </Button>
      </div>
    </div>
  ) : null;

  const modeRow = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f0d6a0]/12 pt-3">
      <div className="min-w-0">
        <p className="text-[10px] tracking-[0.2em] text-[#f0d6a0]/45">
          当前分享模式
        </p>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#f7e6c4]/78">
          {draftKind === 'exclusive'
            ? '专属分享 · 一位朋友'
            : '通用分享 · 一条链接发给所有人'}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        onClick={onOpenManager}
        className="h-8 shrink-0 rounded-full px-2.5 text-[11px] text-[#f0d6a0]/72 hover:bg-[#f0d6a0]/8 hover:text-[#f7e6c4]"
      >
        <Settings2 className="mr-1 size-3.5" />
        分享管理
      </Button>
    </div>
  );

  const kindSwitch = canChangeKind ? (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="选择分享类型">
      <Button
        type="button"
        role="radio"
        aria-checked={draftKind === 'exclusive'}
        variant={draftKind === 'exclusive' ? 'default' : 'outline'}
        onClick={() => onKindChange('exclusive')}
        className={
          draftKind === 'exclusive'
            ? 'h-8 rounded-lg bg-[#f0d6a0] text-[11px] text-[#06130f] hover:bg-[#f6e0b4]'
            : 'h-8 rounded-lg border-[#f0d6a0]/22 bg-transparent text-[11px] text-[#f5ead4]/70 hover:bg-[#f0d6a0]/8'
        }
      >
        专属
      </Button>
      <Button
        type="button"
        role="radio"
        aria-checked={draftKind === 'universal'}
        variant={draftKind === 'universal' ? 'default' : 'outline'}
        onClick={() => onKindChange('universal')}
        className={
          draftKind === 'universal'
            ? 'h-8 rounded-lg bg-[#f0d6a0] text-[11px] text-[#06130f] hover:bg-[#f6e0b4]'
            : 'h-8 rounded-lg border-[#f0d6a0]/22 bg-transparent text-[11px] text-[#f5ead4]/70 hover:bg-[#f0d6a0]/8'
        }
      >
        通用
      </Button>
    </div>
  ) : null;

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
              相册中的照片和你写下的信件，会先在浏览器里加密，再生成专属分享链接。朋友打开链接后，内容将在浏览器本地解密，随后便能看到你分享的照片和信件。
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

          <div className="rounded-xl border border-[#f0d6a0]/20 bg-[#f0d6a0]/7 px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] tracking-[0.22em] text-[#f0d6a0]/55">
                  随链接一起寄出的一封信
                </p>
                {letter ? (
                  <p className="mt-1 truncate text-[12.5px] text-[#f7e6c4]/86">
                    {LETTER_RECIPIENT_LABELS[letter.recipient]} ·{' '}
                    {letter.salutation.replace(/[:：]\s*$/u, '')}
                  </p>
                ) : (
                  <p className="mt-1 text-[12.5px] text-[#f7e6c4]/86">
                    还未写下这封信
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onWriteLetter}
                className="h-8 shrink-0 border-[#f0d6a0]/30 bg-transparent px-3 text-[11px] text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
              >
                {letter ? '修改这封信' : '写一封吧'}
              </Button>
            </div>
          </div>

          <p className="rounded-xl border border-[#f0d6a0]/18 bg-[#f0d6a0]/6 px-3.5 py-3 text-[11.5px] leading-relaxed text-[#f6e6c8]/72">
            照片和信件都会在浏览器里加密后再上传，服务端只保存密文；解密密钥只放在分享链接的 # 后面。内容仅用于本页展示，7 天后自动删除。请勿上传违法或侵犯他人隐私的内容。
          </p>

          {shareDeleted ? (
            <div className="space-y-2.5">
              {kindSwitch}
              {modeRow}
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
                分享已删除，服务器上的照片和信件已清理。
              </p>
              <Button
                type="button"
                disabled={busy}
                onClick={startPublish}
                className="h-11 w-full rounded-xl border border-[#f0d6a0]/45 bg-[#f0d6a0] text-[13px] font-medium tracking-[0.12em] text-[#06130f] hover:bg-[#f6e0b4] disabled:opacity-45"
              >
                {busy ? '正在上传…' : '重新生成分享'}
              </Button>
              {!canPublish ? (
                <p className="text-[11px] text-[#f5ead4]/45">
                  {SHARE_EMPTY_CONTENT_MESSAGE}
                </p>
              ) : null}
              {invitePanel}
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
                {formatExpiry(shareRecord.expiresAt)} 失效，届时照片和信件会一起删除。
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
              {kindSwitch}
              {modeRow}
              <div className="flex flex-col gap-2.5">
                <Button
                  type="button"
                  disabled={busy || deleting}
                  onClick={startPublish}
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
                {!canPublish ? (
                  <p className="text-[11px] text-[#f5ead4]/45">
                    {SHARE_EMPTY_CONTENT_MESSAGE}
                  </p>
                ) : null}
              </div>

              {invitePanel}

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
              删除后链接立即失效，服务器上的照片和信件会一并删除；对方再打开只会看到「已删除」，且无法恢复。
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
