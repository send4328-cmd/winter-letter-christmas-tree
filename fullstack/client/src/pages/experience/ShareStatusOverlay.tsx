import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';
import { Skeleton } from '@client/src/components/ui/skeleton';

import { parseShareLink } from './share-link';

interface ShareStatusOverlayProps {
  status:
    | 'loading'
    | 'notfound'
    | 'expired'
    | 'deleted'
    | 'incomplete'
    | 'decrypt-error'
    | 'legacy'
    | 'error';
  message?: string;
  onRetry?: () => void;
}

const ShareStatusOverlay = ({
  status,
  message,
  onRetry,
}: ShareStatusOverlayProps) => {
  const navigate = useNavigate();
  const [link, setLink] = useState('');
  const [inputError, setInputError] = useState('');

  if (status === 'loading') {
    return (
      <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#04100c]/66 backdrop-blur-[3px]">
        <div className="w-[min(88vw,22rem)] rounded-2xl border border-[#f0d6a0]/16 bg-[#06130f]/82 px-6 py-6">
          <Skeleton className="h-3 w-24 rounded bg-[#f0d6a0]/20" />
          <Skeleton className="mt-4 h-5 w-52 rounded bg-[#f0d6a0]/14" />
          <Skeleton className="mt-2.5 h-3 w-40 rounded bg-[#f0d6a0]/10" />
          <p className="mt-5 text-[11px] tracking-[0.22em] text-[#f5ead4]/48">
            正在取回这封冬日来信…
          </p>
        </div>
      </div>
    );
  }

  const isLinkIssue =
    status === 'incomplete' ||
    status === 'decrypt-error' ||
    status === 'legacy';

  const title =
    status === 'expired'
      ? '这封信已经过期了'
      : status === 'deleted'
        ? '这封信已被发送者删除'
        : status === 'incomplete'
        ? '链接不完整'
        : status === 'decrypt-error'
          ? '无法解开这封信'
          : status === 'legacy'
            ? '这封信是旧版分享'
            : status === 'notfound'
              ? '没有找到这封信'
              : '没能取回这封信';

  const detail =
    status === 'expired'
      ? '分享链接的有效期是 7 天，照片已经随链接一起删除。'
      : status === 'deleted'
        ? '发送者已经把这封信和服务器上的照片一起删除了，链接无法恢复。'
        : status === 'incomplete'
        ? '链接不完整，请向发件人重新要一份完整链接'
        : status === 'decrypt-error'
          ? '链接里的密钥解不开这封信，可能链接被改动过。请向发件人重新要一份完整链接。'
          : status === 'legacy'
            ? '这条链接是旧版分享，里面没有解密密钥，已经无法打开。请让发件人重新生成一条完整链接。'
            : status === 'notfound'
              ? '可能是链接写错了，或者这封信不存在。'
              : message || '网络开了个小差，稍后再打开试试。';

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = parseShareLink(link);
    if (!parsed) {
      setInputError('链接格式不对，请粘贴包含 # 密钥的完整分享链接');
      return;
    }
    setInputError('');
    navigate(`/s/${parsed.code}#k=${parsed.key}`);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#04100c]/72 px-5 backdrop-blur-[4px]">
      <div className="w-full max-w-[23rem] rounded-2xl border border-[#f0d6a0]/22 bg-[#06130f]/94 px-6 py-7 text-center shadow-[0_30px_90px_rgb(0_0_0_/_0.7)]">
        <p className="text-[10px] tracking-[0.42em] text-[#f0d6a0]/55">
          WINTER LETTER
        </p>
        <h2
          className="mt-3 text-2xl font-normal text-[#f7ecd8]"
          style={{ fontFamily: '"Ma Shan Zheng", "Songti SC", serif' }}
        >
          {title}
        </h2>
        <p className="mt-3 text-[12.5px] leading-relaxed text-[#f5ead4]/62">
          {detail}
        </p>

        {isLinkIssue ? (
          <form className="mt-6 space-y-2 text-left" onSubmit={handleSubmit}>
            <label
              htmlFor="share-retry-link"
              className="block text-[10px] tracking-[0.22em] text-[#f0d6a0]/58"
            >
              重新输入完整链接
            </label>
            <div className="flex gap-2">
              <Input
                id="share-retry-link"
                value={link}
                onChange={event => setLink(event.target.value)}
                placeholder="粘贴完整分享链接"
                autoComplete="off"
                spellCheck={false}
                className="h-10 min-w-0 border-[#f0d6a0]/22 bg-[#02100b] text-[12px] text-[#f5ead4]/85 placeholder:text-[#f5ead4]/32 focus-visible:ring-[#f0d6a0]/40"
              />
              <Button
                type="submit"
                variant="outline"
                className="h-10 shrink-0 border-[#f0d6a0]/34 bg-transparent px-3 text-[12px] text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
              >
                打开
              </Button>
            </div>
            {inputError ? (
              <p role="alert" className="text-[11px] leading-relaxed text-[#f0b5a0]">
                {inputError}
              </p>
            ) : null}
          </form>
        ) : null}

        {status === 'error' && onRetry ? (
          <Button
            type="button"
            variant="outline"
            onClick={onRetry}
            className="mt-5 min-h-10 w-full rounded-xl border-[#f0d6a0]/40 bg-transparent text-[12px] tracking-[0.12em] text-[#f7e6c4] hover:bg-[#f0d6a0]/10"
          >
            重新取回这封信
          </Button>
        ) : null}

        <Link
          to="/"
          className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#f0d6a0]/40 px-5 text-[12px] tracking-[0.12em] text-[#f7e6c4] transition-colors hover:bg-[#f0d6a0]/10"
        >
          <ArrowLeft className="size-3.5" />
          写一封自己的
        </Link>
      </div>
    </div>
  );
};

export default ShareStatusOverlay;
