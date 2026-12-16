import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Trash2, X } from 'lucide-react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';
import { motion } from 'framer-motion';

import {
  LETTER_MAX_BODY,
  LETTER_MAX_SALUTATION,
  LETTER_MAX_SIGNATURE,
  LETTER_RECIPIENT_LABELS,
  LETTER_RECIPIENTS,
  type LetterContent,
  type LetterRecipient,
} from '@shared/api.interface';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@client/src/components/ui/alert-dialog';
import { Button } from '@client/src/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@client/src/components/ui/form';
import { Input } from '@client/src/components/ui/input';
import { Textarea } from '@client/src/components/ui/textarea';

import {
  createInitialLetterDrafts,
  formatLetterBody,
} from './letter-defaults';

const letterFormSchema = z.object({
  salutation: z
    .string()
    .trim()
    .min(1, '请写一个称呼')
    .max(LETTER_MAX_SALUTATION, `称呼不能超过 ${LETTER_MAX_SALUTATION} 个字`),
  body: z
    .string()
    .min(1, '正文不能为空')
    .max(LETTER_MAX_BODY, `正文不能超过 ${LETTER_MAX_BODY} 个字`)
    .refine(value => value.trim().length > 0, '正文不能为空'),
  signature: z
    .string()
    .trim()
    .min(1, '请写一个落款')
    .max(LETTER_MAX_SIGNATURE, `落款不能超过 ${LETTER_MAX_SIGNATURE} 个字`),
});

type LetterFormInput = z.input<typeof letterFormSchema>;
type LetterFormOutput = z.output<typeof letterFormSchema>;

interface LetterComposerProps {
  initialLetter: LetterContent | null;
  onConfirm: (letter: LetterContent) => void;
  onCancel: () => void;
  onDelete: () => void;
}

const LetterComposer = ({
  initialLetter,
  onConfirm,
  onCancel,
  onDelete,
}: LetterComposerProps) => {
  const draftsRef = useRef(createInitialLetterDrafts(initialLetter));
  const [recipient, setRecipient] = useState<LetterRecipient>(
    initialLetter?.recipient ?? 'self',
  );
  const [deleteOpen, setDeleteOpen] = useState(false);
  const form = useForm<LetterFormInput, unknown, LetterFormOutput>({
    resolver: zodResolver(letterFormSchema),
    defaultValues: draftsRef.current[recipient],
  });

  const switchRecipient = (next: LetterRecipient) => {
    if (next === recipient) return;
    const current = form.getValues();
    draftsRef.current[recipient] = { recipient, ...current };
    setRecipient(next);
    form.reset(draftsRef.current[next]);
  };

  const submit: SubmitHandler<LetterFormOutput> = data => {
    const letter: LetterContent = {
      recipient,
      salutation: data.salutation,
      body: formatLetterBody(data.body),
      signature: data.signature,
    };
    onConfirm(letter);
  };

  return (
    <motion.section
      aria-label="写一封信"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--c-10-21-18-66)] py-4 px-3 backdrop-blur-[3px] sm:px-6 sm:py-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
    >
      <motion.div
        className="noel-glass relative flex max-h-[min(88vh,calc(100dvh-2rem))] w-[min(92vw,560px)] min-w-0 flex-col overflow-hidden rounded-[18px]"
        initial={{ opacity: 0, scale: 0.972, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.978, y: 6 }}
        transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(ellipse_at_50%_0%,var(--c-216-180-119-14),transparent_72%)]"
        />

        <header className="relative shrink-0 px-5 pb-1 pt-5 sm:px-7 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="noel-eyebrow">WRITE A LETTER</p>
              <h1 className="noel-title mt-2 text-[19px] leading-snug tracking-[0.06em] sm:text-[21px]">
                把这份极光，送给此刻的 TA
              </h1>
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-label="取消写信"
              className="h-8 w-8 shrink-0 rounded-full p-0 text-[var(--noel-ivory-faint)] transition-colors duration-[220ms] hover:bg-[var(--noel-gold-wash)] hover:text-[var(--noel-gold-hi)]"
              onClick={onCancel}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(submit)}
            className="relative flex min-h-0 flex-1 flex-col"
          >
            <div className="noel-scroll min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5 pt-4 sm:px-7">
              <div className="noel-panel-soft rounded-xl px-4 py-4 sm:px-5">
                <p className="noel-label">这份信，写给谁</p>
                <div
                  role="radiogroup"
                  aria-label="选择收信对象"
                  className="mt-3 flex flex-wrap gap-2"
                >
                  {LETTER_RECIPIENTS.map(item => {
                    const checked = recipient === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        onClick={() => switchRecipient(item)}
                        className="noel-chip h-8 rounded-full px-3.5 text-[12px] tracking-[0.1em]"
                      >
                        {LETTER_RECIPIENT_LABELS[item]}
                      </button>
                    );
                  })}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[var(--noel-ivory-ghost)]">
                  切换对象会载入对应的默认文字；已经改过的内容会留在原来那一类里。
                </p>
              </div>

              <div className="noel-panel-soft mt-3 min-w-0 space-y-5 rounded-xl px-4 py-4 sm:px-5 sm:py-5">
                <FormField
                  control={form.control}
                  name="salutation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="noel-label">称呼</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="亲爱的老己："
                          className="noel-input noel-break-anywhere h-10 w-full min-w-0 rounded-lg text-[13.5px]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="body"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="noel-label">正文</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={8}
                          placeholder="把想说的话，慢慢写下来。可以是今年想对 TA 说的第一句话。"
                          className="noel-input noel-break-anywhere min-h-[200px] w-full min-w-0 resize-y rounded-lg text-[13.5px] leading-[1.9]"
                          onBlur={() => {
                            const next = formatLetterBody(field.value);
                            if (next !== field.value) field.onChange(next);
                            field.onBlur();
                          }}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="signature"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="noel-label">落款</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="——爱你老己"
                          className="noel-input noel-break-anywhere h-10 w-full min-w-0 rounded-lg text-[13.5px]"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="noel-divider relative shrink-0 bg-[var(--c-6-16-13-60)] px-5 py-3.5 sm:px-7">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  className="noel-ghost h-10 rounded-full px-4 text-[12px] tracking-[0.12em]"
                  onClick={onCancel}
                >
                  取消
                </Button>
                {initialLetter ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-10 rounded-full px-3 text-[11.5px] text-[var(--noel-ivory-faint)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-10)] hover:text-[var(--noel-danger)]"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    删除这封信
                  </Button>
                ) : null}
                <span className="flex-1" />
                <Button
                  type="submit"
                  className="noel-primary h-10 shrink-0 rounded-full px-6 text-[12.5px] tracking-[0.14em]"
                >
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  确认
                </Button>
              </div>
              <p className="mt-2 text-[10.5px] leading-relaxed tracking-[0.02em] text-[var(--noel-ivory-ghost)]">
                确认只把信保存在本地；在分享弹窗点「生成分享链接 / 更新分享内容」时才会加密上传。
              </p>
            </div>
          </form>
        </Form>
      </motion.div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="noel-glass w-[min(92vw,420px)] rounded-2xl p-5 text-[var(--noel-ivory)]">
          <AlertDialogHeader>
            <AlertDialogTitle className="noel-title text-[17px]">
              删除这封信？
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[12.5px] leading-relaxed text-[var(--noel-mint-faint)]">
              本地草稿会立即清空；分享链接里的信会在下次点「更新分享内容」时一起移除。删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="noel-ghost h-10 rounded-full text-[12px] tracking-[0.12em]">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-10 rounded-full border border-[var(--c-224-160-138-40)] bg-[var(--c-224-160-138-14)] text-[12px] text-[var(--noel-danger)] transition-colors duration-[220ms] hover:bg-[var(--c-224-160-138-22)]"
              onClick={() => {
                setDeleteOpen(false);
                onDelete();
              }}
            >
              删除这封信
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </motion.section>
  );
};

export default LetterComposer;
