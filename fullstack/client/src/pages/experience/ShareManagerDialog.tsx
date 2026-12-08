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
  if (draft.status === 'revoked') return 'text-[#f0b5a0]/80';
  if (!draft.share) return 'text-[#f5ead4]/45';
  if (draft.status === 'expired') return 'text-[#f0b5a0]/70';
  return 'text-[#b9d6a8]/80';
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
      className={`min-w-0 rounded-xl border px-3.5 py-3 ${
        active
          ? 'border-[#f0d6a0]/38 bg-[#f0d6a0]/7'
          : 'border-[#f0d6a0]/16 bg-[#04100c]/45'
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
                className="h-8 min-w-0 flex-1 rounded-lg border-[#f0d6a0]/28 bg-[#02100b] text-[12px] text-[#f5ead4] placeholder:text-[#f5ead4]/28"
              />
              <Button
                type="button"
                size="sm"
                onClick={onSaveNote}
                className="h-8 shrink-0 rounded-lg bg-[#f0d6a0] px-2.5 text-[11px] text-[#06130f] hover:bg-[#f6e0b4]"
              >
                保存
              </Button>
            </div>
          ) : (
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="min-w-0 truncate text-[13px] text-[#f7ecd8]">
                {draft.note.trim() || '未命名'}
              </h3>
              {active ? (
                <span className="shrink-0 rounded-full border border-[#f0d6a0]/25 px-1.5 py-0.5 text-[9px] text-[#f0d6a0]/72">
                  当前编辑
                </span>
              ) : null}
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="修改备注"
                onClick={onStartEdit}
                className="size-6 shrink-0 text-[#f5ead4]/42 hover:bg-[#f0d6a0]/8 hover:text-[#f7e6c4]"
              >
                <PencilLine className="size-3.5" />
              </Button>
            </div>
          )}
          <p className="mt-1 text-[11px] text-[#f5ead4]/58">
            {photoCount} 张照片 · {hasLetter ? '含信' : '不含信'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-[#f5ead4]/40">
            <span>{formatDateTime(draft.createdAt)}</span>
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
          className="h-7 rounded-lg border-[#f0d6a0]/22 bg-transparent px-2 text-[10.5px] text-[#f5ead4]/72 hover:bg-[#f0d6a0]/8 hover:text-[#f7e6c4]"
        >
          <Copy className="mr-1 size-3" />
          复制链接
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onView}
          className="h-7 rounded-lg border-[#f0d6a0]/22 bg-transparent px-2 text-[10.5px] text-[#f5ead4]/72 hover:bg-[#f0d6a0]/8 hover:text-[#f7e6c4]"
        >
          <Eye className="mr-1 size-3" />
          查看内容
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={onEditContent}
          className="h-7 rounded-lg border-[#f0d6a0]/22 bg-transparent px-2 text-[10.5px] text-[#f5ead4]/72 hover:bg-[#f0d6a0]/8 hover:text-[#f7e6c4]"
        >
          <PencilLine className="mr-1 size-3" />
          修改内容
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={!canRevoke || busy}
          onClick={onRevoke}
          className="h-7 rounded-lg px-2 text-[10.5px] text-[#f5ead4]/46 hover:bg-[#f0b5a0]/8 hover:text-[#f0b5a0]"
        >
          <Link2Off className="mr-1 size-3" />
          撤销链接
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy}
          onClick={onDelete}
          className="h-7 rounded-lg px-2 text-[10.5px] text-[#f5ead4]/34 hover:bg-[#e0a08a]/10 hover:text-[#f0b5a0]"
        >
          <Trash2 className="mr-1 size-3" />
          删除作品
        </Button>
      </div>
    </article>
  );
};

const LocalLetterPreview = ({ letter }: { letter: LetterContent }) => (
  <div className="rounded-xl border border-[#f0d6a0]/16 bg-[#04100c]/55 p-4">
    <p className="text-[10px] tracking-[0.2em] text-[#f0d6a0]/48">
      {LETTER_RECIPIENT_LABELS[letter.recipient]}
    </p>
    <p className="mt-3 text-[13px] text-[#f7ecd8]">{letter.salutation}</p>
    <p className="mt-3 whitespace-pre-wrap text-[12.5px] leading-6 text-[#f5ead4]/78">
      {letter.body}
    </p>
    <p className="mt-4 text-right text-[12.5px] text-[#f0d6a0]/76">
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
    const result = await onRevoke(targetId);
    setBusyId('');
    if (!result.ok) {
      setActionMessage(result.message ?? '撤销失败，请重试。');
      return;
    }
    setRevokeTarget(null);
    setActionMessage('链接已撤销，其他作品不受影响。');
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    setBusyId(targetId);
    const result = await onDeleteDraft(targetId);
    setBusyId('');
    if (!result.ok) {
      setActionMessage(result.message ?? '删除作品失败，请重试。');
      return;
    }
    setDeleteTarget(null);
    setActionMessage('作品已删除。');
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="grid max-h-[86vh] w-[min(92vw,560px)] max-w-[min(92vw,560px)] grid-cols-1 gap-0 overflow-hidden rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-0 text-[#f5ead4] shadow-[0_30px_90px_rgb(0_0_0_/_0.72)] max-sm:max-w-[min(92vw,560px)] [&>*]:min-w-0"
          style={{ fontFamily: '"Avenir Next", "PingFang SC", sans-serif' }}
        >
          <DialogHeader className="shrink-0 gap-1.5 border-b border-[#f0d6a0]/12 px-5 pb-3 pt-5 pr-12 text-left sm:px-6">
            <p className="text-[10px] tracking-[0.36em] text-[#f0d6a0]/52">
              SHARE ARCHIVE
            </p>
            <DialogTitle
              className="text-xl leading-tight font-normal text-[#f7ecd8]"
              style={{ fontFamily: '"Ma Shan Zheng", "Songti SC", serif' }}
            >
              分享管理
            </DialogTitle>
            <DialogDescription className="text-[11.5px] leading-relaxed text-[#f5ead4]/52">
              备注只保存在这台设备，不会上传。每条专属作品都有独立的链接和密钥。
            </DialogDescription>
          </DialogHeader>

          <Tabs
            value={tab}
            onValueChange={value => setTab(value as DraftKind)}
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <TabsList className="mx-5 mt-3 grid h-9 w-auto shrink-0 grid-cols-2 rounded-lg border border-[#f0d6a0]/12 bg-[#04100c]/55 p-1 sm:mx-6">
              <TabsTrigger
                value="exclusive"
                className="rounded-md text-[11.5px] text-[#f5ead4]/58 data-[state=active]:bg-[#f0d6a0]/14 data-[state=active]:text-[#f7e6c4]"
              >
                专属分享 · {exclusiveDrafts.length}
              </TabsTrigger>
              <TabsTrigger
                value="universal"
                className="rounded-md text-[11.5px] text-[#f5ead4]/58 data-[state=active]:bg-[#f0d6a0]/14 data-[state=active]:text-[#f7e6c4]"
              >
                通用分享 · {universalDrafts.length}
              </TabsTrigger>
            </TabsList>

            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5 pt-3 sm:px-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#f5ead4]/46">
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
                  className="h-8 rounded-lg border-[#f0d6a0]/26 bg-transparent px-2.5 text-[11px] text-[#f0d6a0]/78 hover:bg-[#f0d6a0]/8"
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
                  className="mb-3 rounded-lg border border-[#f0d6a0]/18 bg-[#f0d6a0]/6 px-3 py-2 text-[11px] leading-relaxed text-[#f7e6c4]/78"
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
                        setRevokeTarget(draft);
                      }}
                      onDelete={() => {
                        setActionMessage('');
                        setDeleteTarget(draft);
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[#f0d6a0]/18 px-4 py-8 text-center">
                  <p className="text-[12px] text-[#f5ead4]/58">
                    {tab === 'exclusive'
                      ? '还没有专属作品。新建一条，把不同的照片和信寄给不同的人。'
                      : '还没有通用作品。通用链接只有一条，可以反复更新。'}
                  </p>
                  <Button
                    type="button"
                    onClick={() => create(tab)}
                    className="mt-3 h-9 rounded-lg bg-[#f0d6a0] px-4 text-[12px] text-[#06130f] hover:bg-[#f6e0b4]"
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
          className="max-h-[86vh] w-[min(92vw,560px)] max-w-[min(92vw,560px)] grid-cols-1 gap-4 overflow-x-hidden overflow-y-auto overscroll-contain rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-5 text-[#f5ead4] shadow-[0_30px_90px_rgb(0_0_0_/_0.72)] max-sm:max-w-[min(92vw,560px)] [&>*]:min-w-0"
          style={{ fontFamily: '"Avenir Next", "PingFang SC", sans-serif' }}
        >
          <DialogHeader className="gap-1.5 pr-7 text-left">
            <p className="text-[10px] tracking-[0.3em] text-[#f0d6a0]/52">
              LOCAL PREVIEW
            </p>
            <DialogTitle className="text-lg font-normal text-[#f7ecd8]">
              {viewingDraft?.note.trim() || '未命名'}
            </DialogTitle>
            <DialogDescription className="text-[11.5px] leading-relaxed text-[#f5ead4]/52">
              只读预览，内容直接来自本地作品，不会向服务端请求解密。
            </DialogDescription>
          </DialogHeader>

          {viewLoading ? (
            <div className="grid grid-cols-2 gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton
                  key={index}
                  className="aspect-[4/3] rounded-xl bg-[#f0d6a0]/8"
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
                  className="aspect-[4/3] w-full rounded-xl border border-[#f0d6a0]/12 object-cover"
                />
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-[#f0d6a0]/16 px-4 py-6 text-center text-[11.5px] text-[#f5ead4]/46">
              这条作品没有本地照片。
            </p>
          )}

          {viewingDraft?.letter ? (
            <LocalLetterPreview letter={viewingDraft.letter} />
          ) : (
            <p className="rounded-xl border border-dashed border-[#f0d6a0]/16 px-4 py-4 text-center text-[11.5px] text-[#f5ead4]/46">
              这条作品没有信件。
            </p>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(revokeTarget)}
        onOpenChange={next => {
          if (!next) setRevokeTarget(null);
        }}
      >
        <AlertDialogContent className="w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-5 text-[#f5ead4]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle className="text-lg font-normal text-[#f7ecd8]">
              撤销这条链接？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[#f5ead4]/66">
              链接会立即失效，服务器上的照片和信会一并删除。作品仍保留在本机，可以重新生成链接；其他作品不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={Boolean(busyId)}
              className="h-10 border-[#f0d6a0]/25 bg-transparent text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void confirmRevoke()}
              className="h-10 border border-[#e0a08a]/40 bg-[#e0a08a]/14 text-[#f0b5a0] hover:bg-[#e0a08a]/22"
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
          if (!next) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent className="w-[min(90vw,420px)] max-w-[min(90vw,420px)] gap-4 rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] p-5 text-[#f5ead4]">
          <AlertDialogHeader className="gap-2 text-left">
            <AlertDialogTitle className="text-lg font-normal text-[#f7ecd8]">
              删除这条作品？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[#f5ead4]/66">
              会先撤销它的分享链接，再删除只属于这条作品的本地照片和信件。被其他作品共用的照片会保留。删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel
              disabled={Boolean(busyId)}
              className="h-10 border-[#f0d6a0]/25 bg-transparent text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
            >
              取消
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void confirmDelete()}
              className="h-10 border border-[#e0a08a]/40 bg-[#e0a08a]/14 text-[#f0b5a0] hover:bg-[#e0a08a]/22"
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
