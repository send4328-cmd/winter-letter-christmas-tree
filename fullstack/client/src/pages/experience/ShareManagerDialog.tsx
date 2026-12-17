import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Eye,
  Link2Off,
  Loader2,
  PencilLine,
  Plus,
  Trash2,
} from 'lucide-react';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@client/src/components/ui/alert-dialog';
import { Button } from '@client/src/components/ui/button';
import { getApiErrorMessage } from '@client/src/lib/api-error';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@client/src/components/ui/dialog';
import { Image } from '@client/src/components/ui/image';
import { Input } from '@client/src/components/ui/input';
import { Skeleton } from '@client/src/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@client/src/components/ui/tabs';
import {
  LETTER_RECIPIENT_LABELS,
  type LetterContent,
} from '@shared/api.interface';

import { MAX_EXCLUSIVE_DRAFTS } from './draft-storage';
import { isValidShareKey } from './share-crypto';
import { buildShareUrl } from './share-link';
import { formatDateTime } from './share-storage';
import type { AlbumPhoto, Draft, DraftKind } from './types';

interface DraftActionResult {
  ok: boolean;
  message?: string;
}

interface ShareManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  drafts: Draft[];
  activeId: string;
  onCreate: (kind: DraftKind) => DraftActionResult;
  onSwitchDraft: (draftId: string) => void;
  onRename: (draftId: string, note: string) => void;
  onLoadPhotos: (draft: Draft) => Promise<AlbumPhoto[]>;
  onRevoke: (draftId: string) => Promise<DraftActionResult>;
  onDeleteDraft: (draftId: string) => Promise<DraftActionResult>;
}

const statusLabel = (draft: Draft): string => {
  if (draft.status === 'revoked') return '已撤销';
  if (!draft.share) return '未发布';
  const expiresAt = new Date(draft.share.expiresAt).getTime();
  if (Number.isNaN(expiresAt) || expiresAt <= Date.now()) return '已过期';
  const days = Math.max(0, Math.ceil((expiresAt - Date.now()) / 86400000));
  return `有效 · 剩余 ${days} 天`;
};

const statusTone = (draft: Draft): string => {
  if (draft.status === 'revoked') return 'text-[var(--noel-danger)]';
  if (!draft.share) return 'text-[var(--noel-ivory-ghost)]';
  if (draft.status === 'expired') return 'text-[var(--c-224-160-138-75)]';
  return 'text-[var(--c-158-179-165-92)]';
};

const DraftListItem = ({
  draft,
  active,
  editing,
  noteDraft,
  busy,
  onStartEdit,
  onNoteDraft,
  onSaveNote,
  onCopy,
  onView,
  onEditContent,
  onRevoke,
  onDelete,
}: {
  draft: Draft;
  active: boolean;
  editing: boolean;
  noteDraft: string;
  busy: boolean;
  onStartEdit: () => void;
  onNoteDraft: (note: string) => void;
  onSaveNote: () => void;
  onCopy: () => void;
  onView: () => void;
  onEditContent: () => void;
  onRevoke: () => void;
  onDelete: () => void;
}) => {
  const share = draft.share;
  const photoCount = draft.photoIds.length || share?.photoCount || 0;
  const hasLetter = Boolean(draft.letter) || Boolean(share?.hasLetter);
  const canCopy =
    draft.status !== 'revoked' &&
    Boolean(share?.key && isValidShareKey(share.key));
  const canRevoke = Boolean(share) && draft.status !== 'revoked';

  return (
    <article
      className={`min-w-0 rounded-xl border px-3.5 py-3 transition-colors duration-[220ms] ${
        active
          ? 'border-[var(--noel-gold-line-strong)] bg-[var(--noel-gold-wash)]'
          : 'border-[var(--noel-gold-line)] bg-[var(--c-4-16-12-42)]'
      }`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          {editing ? (
            <div className="flex min-w-0 items-center gap-2">
              <Input
                autoFocus
                value={noteDraft}
                onChange={event => onNoteDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter') onSaveNote();
                  if (event.key === 'Escape') onSaveNote();
                }}
                placeholder="给这条作品起个备注"
                aria-label="作品备注"
                maxLength={40}
                className="noel-input h-8 min-w-0 flex-1 rounded-lg text-[12px]"
              />
              <Button
                type="button"
                size="sm"
                onClick={onSaveNote}
                className="noel-primary h-8 shrink-0 rounded-full px-3 text-[11px]"
              >
                保存
              </Button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="noel-title min-w-0 truncate text-[13.5px]">
                {draft.note.trim() || '未命名'}
              </h3>
              {active ? (
                <span className="shrink-0 rounded-full border border-[var(--noel-gold-line-strong)] px-1.5 py-0.5 text-[9px] tracking-[0.08em] text-[var(--c-216-180-119-78)]">
                  当前编辑
                </span>
              ) : null}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="修改备注"
                onClick={onStartEdit}
                className="size-6 shrink-0 text-[var(--noel-ivory-ghost)] transition-colors duration-[220ms] hover:bg-[var(--noel-gold-wash)] hover:text-[var(--noel-gold-hi)]"
              >
                <PencilLine className="size-3.5" />
              </Button>
            </div>
          )}
          <p className="mt-1 text-[11px] text-[var(--noel-mint-faint)]">
            {photoCount} 张照片 · {hasLetter ? '含信' : '不含信'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-[var(--noel-ivory-ghost)]">
            <span className="tabular-nums">{formatDateTime(draft.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className={statusTone(draft)}>{statusLabel(draft)}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          disabled={!canCopy || busy}
          onClick={onCopy}
          className="noel-ghost h-7 rounded-full px-2.5 text-[10.5px]"
        >
          <Copy className="mr-1 size-3" />
          复制链接
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onView}
          className="noel-ghost h-7 rounded-full px-2.5 text-[10.5px]"
        >
          <Eye className="mr-1 size-3" />
          查看内容
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onEditContent}
          className="noel-ghost h-7 rounded-full px-2.5 text-[10.5px]"
        >
          <PencilLine className="mr-1 size-3" />
          修改内容
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!canRevoke || busy}
          onClick={onRevoke}
          className="h-7 rounded-full px-2.5 text-[10.5px] text-[var(--noel-ivory-faint)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-8)] hover:text-[var(--noel-danger)]"
        >
          <Link2Off className="mr-1 size-3" />
          撤销链接
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onDelete}
          className="h-7 rounded-full px-2.5 text-[10.5px] text-[var(--noel-ivory-ghost)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-10)] hover:text-[var(--noel-danger)]"
        >
          <Trash2 className="mr-1 size-3" />
          删除作品
        </Button>
      </div>
    </article>
  );
};

const LocalLetterPreview = ({ letter }: { letter: LetterContent }) => (
  <div className="noel-panel-soft rounded-xl p-4">
    <p className="text-[9.5px] tracking-[0.3em] text-[var(--c-216-180-119-50)]">
      {LETTER_RECIPIENT_LABELS[letter.recipient]}
    </p>
    <p className="noel-title mt-3 text-[13.5px]">{letter.salutation}</p>
    <p className="mt-3 whitespace-pre-wrap noel-paper-body text-[12.5px] leading-[1.9] text-[var(--noel-ivory-soft)]">
      {letter.body}
    </p>
    <p className="mt-4 text-right text-[12.5px] text-[var(--c-216-180-119-78)]">
      {letter.signature}
    </p>
  </div>
);

const ShareManagerDialog = ({
  open,
  onOpenChange,
  drafts,
  activeId,
  onCreate,
  onSwitchDraft,
  onRename,
  onLoadPhotos,
  onRevoke,
  onDeleteDraft,
}: ShareManagerDialogProps) => {
  const activeDraft = drafts.find(draft => draft.id === activeId);
  const [tab, setTab] = useState<DraftKind>(activeDraft?.kind ?? 'exclusive');
  const [editingId, setEditingId] = useState('');
  const [noteDraft, setNoteDraft] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const [busyId, setBusyId] = useState('');
  const [revokeTarget, setRevokeTarget] = useState<Draft | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Draft | null>(null);
  const [revokeError, setRevokeError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [viewingDraft, setViewingDraft] = useState<Draft | null>(null);
  const [viewPhotos, setViewPhotos] = useState<AlbumPhoto[]>([]);
  const [viewLoading, setViewLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setEditingId('');
      setNoteDraft('');
      setActionMessage('');
      setRevokeTarget(null);
      setDeleteTarget(null);
      setViewingDraft(null);
      setViewPhotos([]);
    }
  }, [open]);

  useEffect(() => {
    if (open && activeDraft) setTab(activeDraft.kind);
  }, [open, activeDraft?.id, activeDraft?.kind]);

  const exclusiveDrafts = useMemo(
    () => drafts.filter(draft => draft.kind === 'exclusive'),
    [drafts],
  );
  const universalDrafts = useMemo(
    () => drafts.filter(draft => draft.kind === 'universal'),
    [drafts],
  );
  const list = tab === 'exclusive' ? exclusiveDrafts : universalDrafts;

  const copyLink = async (draft: Draft) => {
    if (!draft.share?.key || !isValidShareKey(draft.share.key)) {
      setActionMessage('这条作品还没有可复制的完整链接。');
      return;
    }
    try {
      await navigator.clipboard.writeText(
        buildShareUrl(draft.share.code, draft.share.key),
      );
      setActionMessage('链接已复制。');
    } catch {
      setActionMessage('复制失败，请打开分享弹窗手动复制。');
    }
  };

  const viewDraft = async (draft: Draft) => {
    setViewingDraft(draft);
    setViewPhotos([]);
    setViewLoading(true);
    try {
      const photos = await onLoadPhotos(draft);
      setViewPhotos(photos);
    } catch {
      setActionMessage('读取本地照片失败，请稍后重试。');
    } finally {
      setViewLoading(false);
    }
  };

  const create = (kind: DraftKind) => {
    const result = onCreate(kind);
    if (!result.ok) {
      setActionMessage(result.message ?? '新建作品失败。');
      return;
    }
    onOpenChange(false);
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    const targetId = revokeTarget.id;
    setBusyId(targetId);
    setRevokeError('');
    try {
      const result = await onRevoke(targetId);
      if (!result.ok) {
        setRevokeError(result.message ?? '撤销失败，请重试。');
        return;
      }
      setRevokeTarget(null);
      setActionMessage('链接已撤销，其他作品不受影响。');
    } catch (error) {
      setRevokeError(getApiErrorMessage(error, '撤销失败，请重试。'));
    } finally {
      setBusyId('');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setBusyId(targetId);
    setDeleteError('');
    try {
      const result = await onDeleteDraft(targetId);
      if (!result.ok) {
        setDeleteError(result.message ?? '删除作品失败，请重试。');
        return;
      }
      setDeleteTarget(null);
      setActionMessage('作品已删除。');
    } catch (error) {
      setDeleteError(getApiErrorMessage(error, '删除作品失败，请重试。'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="noel-glass grid max-h-[86vh] w-[min(92vw,560px)] max-w-[min(92vw,560px)] grid-cols-1 gap-0 overflow-hidden rounded-[18px] p-0 text-[var(--noel-ivory)] max-sm:max-w-[min(92vw,560px)] [&>*]:min-w-0"
          style={{ fontFamily: "var(--noel-sans)" }}
        >
          <DialogHeader className="shrink-0 gap-1.5 border-b border-[var(--noel-gold-line)] px-5 pb-3 pr-12 pt-5 text-left sm:px-6">
            <p className="noel-eyebrow">SHARE ARCHIVE</p>
            <DialogTitle className="noel-title text-[21px] leading-tight">
              分享管理
            </DialogTitle>
            <DialogDescription className="text-[11.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              备注只保存在这台设备，不会上传。每条专属作品都有独立的链接和密钥。
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={tab}
            onValueChange={value => setTab(value as DraftKind)}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <TabsList className="mx-5 mt-3 grid h-9 w-auto shrink-0 grid-cols-2 rounded-full border border-[var(--noel-gold-line)] bg-[var(--c-4-16-12-55)] p-1 sm:mx-6">
              <TabsTrigger
                value="exclusive"
                className="rounded-full text-[11.5px] text-[var(--noel-mint-faint)] transition-colors duration-[220ms] data-[state=active]:bg-[var(--noel-gold-wash-strong)] data-[state=active]:text-[var(--noel-gold-hi)]"
              >
                专属分享 · {exclusiveDrafts.length}
              </TabsTrigger>
              <TabsTrigger
                value="universal"
                className="rounded-full text-[11.5px] text-[var(--noel-mint-faint)] transition-colors duration-[220ms] data-[state=active]:bg-[var(--noel-gold-wash-strong)] data-[state=active]:text-[var(--noel-gold-hi)]"
              >
                通用分享 · {universalDrafts.length}
              </TabsTrigger>
            </TabsList>

            <div className="noel-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5 pt-3 sm:px-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[var(--noel-ivory-ghost)]">
                  {tab === 'exclusive'
                    ? `最多 ${MAX_EXCLUSIVE_DRAFTS} 条，各自独立`
                    : '全局只保留一条通用链接'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    tab === 'exclusive' &&
                    exclusiveDrafts.length >= MAX_EXCLUSIVE_DRAFTS
                  }
                  onClick={() => create(tab)}
                  className="noel-ghost h-8 rounded-full px-3 text-[11px]"
                >
                  <Plus className="mr-1 size-3.5" />
                  {tab === 'exclusive'
                    ? '新建专属'
                    : universalDrafts.length
                      ? '切到通用作品'
                      : '新建通用'}
                </Button>
              </div>

              {actionMessage ? (
                <p
                  role="status"
                  className="mb-3 rounded-lg border border-[var(--noel-gold-line)] bg-[var(--noel-gold-wash)] px-3 py-2 text-[11px] leading-relaxed text-[var(--noel-gold-hi)]"
                >
                  {actionMessage}
                </p>
              ) : null}

              {list.length ? (
                <div className="space-y-2.5">
                  {list.map(draft => (
                    <DraftListItem
                      key={draft.id}
                      draft={draft}
                      active={draft.id === activeId}
                      editing={draft.id === editingId}
                      noteDraft={noteDraft}
                      busy={busyId === draft.id}
                      onStartEdit={() => {
                        setEditingId(draft.id);
                        setNoteDraft(draft.note);
                      }}
                      onNoteDraft={setNoteDraft}
                      onSaveNote={() => {
                        onRename(draft.id, noteDraft.trim());
                        setEditingId('');
                      }}
                      onCopy={() => void copyLink(draft)}
                      onView={() => void viewDraft(draft)}
                      onEditContent={() => {
                        onSwitchDraft(draft.id);
                        onOpenChange(false);
                      }}
                      onRevoke={() => {
                        setActionMessage('');
                        setRevokeError('');
                        setRevokeTarget(draft);
                      }}
                      onDelete={() => {
                        setActionMessage('');
                        setDeleteError('');
                        setDeleteTarget(draft);
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--noel-gold-line)] px-4 py-8 text-center">
                  <p className="text-[12px] text-[var(--noel-ivory-faint)]">
                    {tab === 'exclusive'
                      ? '还没有专属作品。新建一条，把不同的照片和信寄给不同的人。'
                      : '还没有通用作品。通用链接只有一条，可以反复更新。'}
                  </p>
                  <Button
                    type="button"
                    onClick={() => create(tab)}
                    className="noel-primary mt-3 h-9 rounded-full px-4 text-[12px] tracking-[0.1em]"
                  >
                    新建{tab === 'exclusive' ? '专属' : '通用'}分享
                  </Button>
                </div>
              )}
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(viewingDraft)}
        onOpenChange={next => {
          if (!next) {
            setViewingDraft(null);
            setViewPhotos([]);
          }
        }}
      >
        <DialogContent
          className="noel-glass max-h-[86vh] w-[min(92vw,560px)] max-w-[min(92vw,560px)] grid-cols-1 gap-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-[18px] p-5 text-[var(--noel-ivory)] max-sm:max-w-[min(92vw,560px)] [&>*]:min-w-0"
          style={{ fontFamily: "var(--noel-sans)" }}
        >
          <DialogHeader className="gap-1.5 pr-7 text-left">
            <p className="noel-eyebrow">LOCAL PREVIEW</p>
            <DialogTitle className="noel-title text-[18px]">
              {viewingDraft?.note.trim() || '未命名'}
            </DialogTitle>
            <DialogDescription className="text-[11.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              只读预览，内容直接来自本地作品，不会向服务端请求解密。
            </DialogDescription>
          </DialogHeader>

          {viewLoading ? (
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton
                  key={index}
                  className="aspect-[4/3] rounded-xl bg-[var(--c-216-180-119-8)]"
                />
              ))}
            </div>
          ) : viewPhotos.length ? (
            <div className="grid grid-cols-2 gap-2">
              {viewPhotos.map((photo, index) => (
                <Image
                  key={photo.id}
                  src={photo.url}
                  alt={`作品照片 ${index + 1}`}
                  className="aspect-[4/3] w-full rounded-xl border border-[var(--noel-gold-line)] object-cover"
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[var(--noel-gold-line)] px-4 py-6 text-center text-[11.5px] text-[var(--noel-ivory-ghost)]">
              这条作品没有本地照片。
            </p>
          )}

          {viewingDraft?.letter ? (
            <LocalLetterPreview letter={viewingDraft.letter} />
          ) : (
            <p className="rounded-xl border border-dashed border-[var(--noel-gold-line)] px-4 py-4 text-center text-[11.5px] text-[var(--noel-ivory-ghost)]">
              这条作品没有信件。
            </p>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(revokeTarget)}
        onOpenChange={next => {
          if (!next) {
            setRevokeTarget(null);
            setRevokeError('');
          }
        }}
      >
        <AlertDialogContent className="noel-glass w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl p-5 text-[var(--noel-ivory)]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle className="noel-title text-[18px]">
              撤销这条链接？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              链接会立即失效，服务器上的照片和信会一并删除。作品仍保留在本机，可以重新生成链接；其他作品不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {revokeError ? (
            <p
              role="alert"
              className="rounded-xl border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--noel-danger)]"
            >
              {revokeError}
            </p>
          ) : null}
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={Boolean(busyId)}
              className="noel-ghost h-10 rounded-full text-[12px] tracking-[0.12em]"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void confirmRevoke()}
              className="h-10 rounded-full border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] text-[12px] text-[var(--noel-danger)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-22)]"
            >
              {busyId ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}
              确认撤销
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={next => {
          if (!next) {
            setDeleteTarget(null);
            setDeleteError('');
          }
        }}
      >
        <AlertDialogContent className="noel-glass w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl p-5 text-[var(--noel-ivory)]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle className="noel-title text-[18px]">
              删除这条作品？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              会先撤销它的分享链接，再删除只属于这条作品的本地照片和信件。被其他作品共用的照片会保留。删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError ? (
            <p
              role="alert"
              className="rounded-xl border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] px-3 py-2 text-[11.5px] leading-relaxed text-[var(--noel-danger)]"
            >
              {deleteError}
            </p>
          ) : null}
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={Boolean(busyId)}
              className="noel-ghost h-10 rounded-full text-[12px] tracking-[0.12em]"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void confirmDelete()}
              className="h-10 rounded-full border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] text-[12px] text-[var(--noel-danger)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-22)]"
            >
              {busyId ? <Loader2 className="mr-1 size-4 animate-spin" /> : null}
              删除作品
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ShareManagerDialog;
