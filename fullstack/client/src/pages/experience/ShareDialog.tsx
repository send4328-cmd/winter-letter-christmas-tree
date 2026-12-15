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
    <div className="noel-panel-soft rounded-xl px-3.5 py-4">
      <p className="text-[12.5px] leading-relaxed text-[var(--noel-ivory-soft)]">
        要不要再写一封信，把这份冬日的温柔一起送给 TA？
      </p>
      {letter ? (
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--noel-mint-faint)]">
          已经写好一封信，会随链接一起寄出。
        </p>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          type="button"
          disabled={busy}
          onClick={onWriteLetter}
          className="noel-primary h-10 rounded-full text-[12.5px] tracking-[0.1em]"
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
          className="noel-ghost h-10 rounded-full text-[12.5px] tracking-[0.1em]"
        >
          暂时不写
        </Button>
      </div>
    </div>
  ) : null;

  const modeRow = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--noel-gold-line)] pt-3">
      <div className="min-w-0">
        <p className="text-[9.5px] tracking-[0.3em] text-[var(--c-216-180-119-50)]">
          当前分享模式
        </p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--noel-ivory-soft)]">
          {draftKind === 'exclusive'
            ? '专属分享 · 一位朋友'
            : '通用分享 · 一条链接发给所有人'}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        onClick={onOpenManager}
        className="h-8 shrink-0 rounded-full px-2.5 text-[11px] text-[var(--c-216-180-119-72)] transition-colors duration-[220ms] hover:bg-[var(--noel-gold-wash)] hover:text-[var(--noel-gold-hi)]"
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
        variant="outline"
        onClick={() => onKindChange('exclusive')}
        className="noel-chip h-8 rounded-full text-[11.5px] tracking-[0.1em]"
      >
        专属
      </Button>
      <Button
        type="button"
        role="radio"
        aria-checked={draftKind === 'universal'}
        variant="outline"
        onClick={() => onKindChange('universal')}
        className="noel-chip h-8 rounded-full text-[11.5px] tracking-[0.1em]"
      >
        通用
      </Button>
    </div>
  ) : null;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="noel-glass max-h-[88vh] w-[min(92vw,520px)] max-w-[min(92vw,520px)] grid-cols-1 gap-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[18px] p-5 text-[var(--noel-ivory)] sm:max-w-[520px] sm:p-6 max-sm:max-w-[min(92vw,520px)] [&>*]:min-w-0"
          style={{ fontFamily: 'var(--noel-sans)' }}
        >
          <DialogHeader className="min-w-0 gap-2 pr-7 text-left">
            <p className="noel-eyebrow">WINTER LETTER</p>
            <DialogTitle className="noel-title text-[24px] leading-tight">
              把这棵极光圣诞树，寄给朋友
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-[var(--noel-mint-faint)]">
              相册中的照片和你写下的信件，会先在浏览器里加密，再生成专属分享链接。朋友打开链接后，内容将在浏览器本地解密，随后便能看到你分享的照片和信件。
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-[10px] tracking-[0.22em] text-[var(--c-216-180-119-62)]">
              <span>相册里的照片</span>
              <span className="tabular-nums text-[var(--noel-ivory-faint)]">
                {photos.length} / {SHARE_MAX_PHOTOS}
              </span>
            </div>
            <PhotoStrip photos={photos} />
          </div>

          <div className="noel-panel-soft rounded-xl px-3.5 py-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[9.5px] tracking-[0.3em] text-[var(--c-216-180-119-50)]">
                  随链接一起寄出的一封信
                </p>
                {letter ? (
                  <p className="mt-1.5 truncate text-[12.5px] text-[var(--noel-ivory)]">
                    {LETTER_RECIPIENT_LABELS[letter.recipient]} ·{' '}
                    {letter.salutation.replace(/[:：]\s*$/u, '')}
                  </p>
                ) : (
                  <p className="mt-1.5 text-[12.5px] text-[var(--noel-ivory-soft)]">
                    还未写下这封信
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={onWriteLetter}
                className="noel-ghost h-8 shrink-0 rounded-full px-3 text-[11px]"
              >
                {letter ? '修改这封信' : '写一封吧'}
              </Button>
            </div>
          </div>

          <p className="noel-panel-soft rounded-xl px-3.5 py-3 text-[11.5px] leading-relaxed text-[var(--noel-ivory-faint)]">
            照片和信件都会在浏览器里加密后再上传，服务端只保存密文；解密密钥只放在分享链接的 # 后面。内容仅用于本页展示，7 天后自动删除。请勿上传违法或侵犯他人隐私的内容。
          </p>

          {shareDeleted ? (
            <div className="space-y-2.5">
              {kindSwitch}
              {modeRow}
              <div className="flex items-center justify-between text-[10px] tracking-[0.22em] text-[var(--c-216-180-119-62)]">
                <span>分享链接</span>
                <span className="text-[var(--noel-danger)]">已删除</span>
              </div>
              <Input
                readOnly
                disabled
                value=""
                placeholder="分享已删除"
                aria-label="分享链接已删除"
                className="noel-input h-10 cursor-not-allowed text-[12px] opacity-55 disabled:opacity-55"
              />
              <p
                role="status"
                className="rounded-lg border border-[var(--c-224-160-138-20)] bg-[var(--c-224-160-138-7)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--noel-danger)]"
              >
                分享已删除，服务器上的照片和信件已清理。
              </p>
              <Button
                type="button"
                disabled={busy}
                onClick={startPublish}
                className="noel-primary h-11 w-full rounded-full text-[12.5px] tracking-[0.16em] disabled:opacity-45"
              >
                {busy ? '正在上传…' : '重新生成分享'}
              </Button>
              {!canPublish ? (
                <p className="text-[11px] text-[var(--noel-ivory-ghost)]">
                  {SHARE_EMPTY_CONTENT_MESSAGE}
                </p>
              ) : null}
              {invitePanel}
            </div>
          ) : shareRecord ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[10px] tracking-[0.22em] text-[var(--c-216-180-119-62)]">
                <span>分享链接</span>
                <span className="text-[var(--noel-ivory-faint)]">7 天后失效</span>
              </div>
              {shareUrl ? (
                <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                  <Input
                    readOnly
                    value={shareUrl}
                    aria-label="分享链接"
                    title={shareUrl}
                    className="noel-input h-10 w-full min-w-0 truncate text-[12px] sm:flex-1"
                  />
                  <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
                    <Button
                      type="button"
                      variant="outline"
                      disabled={deleting}
                      onClick={onCopy}
                      className="noel-ghost h-10 w-full justify-center gap-2 rounded-full px-3 text-[12px] sm:w-auto sm:shrink-0"
                    >
                      <Copy className="size-4" />
                      复制链接
                    </Button>
                    <Button
                      asChild
                      variant="outline"
                      className="noel-ghost h-10 w-full justify-center gap-2 rounded-full px-3 text-[12px] sm:w-auto sm:shrink-0"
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
                <p className="noel-panel-soft rounded-lg px-3 py-2 text-[11.5px] leading-relaxed text-[var(--noel-ivory-faint)]">
                  这条旧链接没有解密密钥。点下方「重新同步分享」会生成一条带密钥的完整链接。
                </p>
              )}
              <p className="text-[11px] text-[var(--noel-ivory-ghost)]">
                {formatExpiry(shareRecord.expiresAt)} 失效，届时照片和信件会一起删除。
              </p>
            </div>
          ) : null}

          {message ? (
            <p
              role="status"
              className="rounded-lg border border-[var(--noel-gold-line-strong)] bg-[var(--noel-gold-wash)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--noel-gold-hi)]"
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
                  className="noel-primary h-11 w-full rounded-full text-[12.5px] tracking-[0.16em] disabled:opacity-45"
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
                  <p className="text-[11px] text-[var(--c-216-180-119-60)]">
                    相册有变化，更新后链接不变。
                  </p>
                ) : null}
                {!canPublish ? (
                  <p className="text-[11px] text-[var(--noel-ivory-ghost)]">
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
                    className="h-8 px-2 text-[11px] text-[var(--noel-ivory-ghost)] transition-colors duration-[220ms] hover:bg-transparent hover:text-[var(--noel-danger)]"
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
        <AlertDialogContent className="noel-glass w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl p-5 text-[var(--noel-ivory)]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle className="noel-title text-[18px]">
              确定删除这条分享链接？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              删除后链接立即失效，服务器上的照片和信件会一并删除；对方再打开只会看到「已删除」，且无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={deleting}
              className="noel-ghost h-10 rounded-full text-[12px] tracking-[0.12em]"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              className="h-10 rounded-full border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] text-[12px] text-[var(--noel-danger)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-22)]"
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
