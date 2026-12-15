import { useState, type FormEvent } from 'react';
import { ArrowLeft, Mail } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

import { Button } from '@client/src/components/ui/button';
import { Input } from '@client/src/components/ui/input';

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
      <div
        role="status"
        className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(10_21_18_0.74)] px-6 backdrop-blur-[4px]"
      >
        <div className="flex w-[min(88vw,20rem)] flex-col items-center text-center">
          <div className="relative grid h-[68px] w-[68px] place-items-center">
            <span className="absolute inset-0 rounded-full border border-[var(--noel-gold-line)]" />
            <span className="absolute inset-0 animate-[spin_3.2s_linear_infinite] rounded-full border border-transparent border-t-[var(--noel-gold)] border-r-[rgba(216_180_119_0.32)]" />
            <span className="absolute inset-[9px] rounded-full bg-[radial-gradient(circle_at_50%_40%,rgba(216_180_119_0.18),transparent_70%)]" />
            <Mail className="relative h-5 w-5 text-[var(--noel-gold-hi)]" strokeWidth={1.25} />
          </div>

          <p className="noel-title mt-5 text-[15px] tracking-[0.18em] text-[var(--noel-gold-hi)]">
            正在取回这封冬日来信
          </p>
          <p className="mt-2 text-[9.5px] tracking-[0.34em] text-[var(--noel-ivory-ghost)]">
            DECRYPTING IN YOUR BROWSER
          </p>

          <div className="mt-6 flex w-full flex-col gap-2">
            <span className="h-[1px] w-full animate-pulse bg-[linear-gradient(90deg,transparent,rgba(216_180_119_0.28),transparent)]" />
            <span className="mx-auto h-[1px] w-2/3 animate-pulse bg-[linear-gradient(90deg,transparent,rgba(216_180_119_0.18),transparent)]" />
          </div>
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(10_21_18_0.78)] px-5 backdrop-blur-[5px]">
      <div className="noel-glass w-full max-w-[23rem] rounded-2xl px-6 py-7 text-center">
        <p className="noel-eyebrow">WINTER LETTER</p>
        <h2 className="noel-title mt-3 text-[22px] leading-snug tracking-[0.06em]">
          {title}
        </h2>
        <p className="mt-3 text-[12.5px] leading-relaxed text-[var(--noel-mint-faint)]">
          {detail}
        </p>

        {isLinkIssue ? (
          <form className="mt-6 space-y-2 text-left" onSubmit={handleSubmit}>
            <label
              htmlFor="share-retry-link"
              className="noel-label block"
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
                className="noel-input h-10 min-w-0 rounded-lg text-[12px]"
              />
              <Button
                type="submit"
                variant="outline"
                className="noel-ghost h-10 shrink-0 rounded-lg px-3 text-[12px]"
              >
                打开
              </Button>
            </div>
            {inputError ? (
              <p
                role="alert"
                className="text-[11px] leading-relaxed text-[var(--noel-danger)]"
              >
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
            className="noel-ghost mt-5 min-h-10 w-full rounded-full text-[12px] tracking-[0.16em]"
          >
            重新取回这封信
          </Button>
        ) : null}

        <Link
          to="/"
          className="noel-ghost mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-full px-5 text-[12px] tracking-[0.16em]"
        >
          <ArrowLeft className="size-3.5" />
          写一封自己的
        </Link>
      </div>
    </div>
  );
};

export default ShareStatusOverlay;
