import { useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Trash2, X } from 'lucide-react';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { z } from 'zod';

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
    <section
      aria-label="写一封信"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#04100c]/70 px-3 py-4 text-[#f5ead4] backdrop-blur-[2px] sm:px-6 sm:py-8"
    >
      <div className="relative flex max-h-[calc(100dvh-2rem)] w-[min(92vw,520px)] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#f0d6a0]/25 bg-[#06130f] shadow-[0_30px_90px_rgba(0_0_0_/_0.72)] sm:max-h-[calc(100dvh-4rem)]">
        <header className="shrink-0 px-5 pb-1 pt-5 sm:px-6 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] tracking-[0.36em] text-[#f0d6a0]/55">
                A LETTER IN THE AURORA
              </p>
              <h1 className="mt-2 font-['Ma_Shan_Zheng','Songti_SC',serif] text-xl leading-snug text-[#f0d6a0] sm:text-2xl">
                把这份极光，送给此刻的 TA
              </h1>
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-label="取消写信"
              className="h-9 shrink-0 rounded-full px-2.5 text-xs text-[#f5ead4]/62 hover:bg-[#f0d6a0]/8 hover:text-[#f5ead4]"
              onClick={onCancel}
            >
              <X className="mr-1 h-3.5 w-3.5" />
              取消
            </Button>
          </div>
        </header>

        <Form {...form}>
          <form
            noValidate
            onSubmit={form.handleSubmit(submit)}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-5 pb-5 pt-4 sm:px-6">
              <div className="rounded-2xl border border-[#f0d6a0]/18 bg-[#071611]/86 p-4 shadow-[0_18px_50px_rgba(0_0_0_/_0.28)] sm:p-5">
                <p className="text-xs tracking-[0.22em] text-[#f0d6a0]/62">
                  这份信，写给谁
                </p>
                <div
                  role="radiogroup"
                  aria-label="选择收信对象"
                  className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {LETTER_RECIPIENTS.map(item => {
                    const checked = recipient === item;
                    return (
                      <Button
                        key={item}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        variant={checked ? 'default' : 'outline'}
                        className={
                          checked
                            ? 'h-10 rounded-xl bg-[#d9b978] text-[#04100c] hover:bg-[#e8ca8f]'
                            : 'h-10 rounded-xl border-[#f0d6a0]/22 bg-transparent text-[#f5ead4]/78 hover:bg-[#f0d6a0]/8 hover:text-[#f5ead4]'
                        }
                        onClick={() => switchRecipient(item)}
                      >
                        {LETTER_RECIPIENT_LABELS[item]}
                      </Button>
                    );
                  })}
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-[#f5ead4]/45">
                  切换对象会载入对应的默认文字；已经改过的内容会留在原来那一类里。
                </p>
              </div>

              <div className="mt-4 space-y-5 rounded-2xl border border-[#f0d6a0]/18 bg-[#071611]/86 p-4 shadow-[0_18px_50px_rgba(0_0_0_/_0.28)] sm:p-5">
                <FormField
                  control={form.control}
                  name="salutation"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-[#f0d6a0]/78">
                        称呼
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="亲爱的老己："
                          className="h-11 rounded-xl border-[#f0d6a0]/18 bg-[#04100c]/60 text-[#f5ead4] placeholder:text-[#f5ead4]/28"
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
                      <FormLabel className="text-[#f0d6a0]/78">
                        正文
                      </FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={8}
                          placeholder="把想说的话，慢慢写下来。"
                          className="min-h-44 resize-y rounded-xl border-[#f0d6a0]/18 bg-[#04100c]/60 leading-7 text-[#f5ead4] placeholder:text-[#f5ead4]/28"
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
                      <FormLabel className="text-[#f0d6a0]/78">
                        落款
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="——爱你老己"
                          className="h-11 rounded-xl border-[#f0d6a0]/18 bg-[#04100c]/60 text-[#f5ead4] placeholder:text-[#f5ead4]/28"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <div className="shrink-0 border-t border-[#f0d6a0]/12 bg-[#04100c]/82 px-5 py-3 sm:px-6">
              <div className="flex items-center justify-between gap-3">
                {initialLetter ? (
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-9 shrink-0 rounded-full px-2.5 text-[11px] text-[#f5ead4]/54 hover:bg-[#f0d6a0]/8 hover:text-[#f5ead4]/82"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                    删除这封信
                  </Button>
                ) : (
                  <span />
                )}
                <Button
                  type="submit"
                  className="h-10 shrink-0 rounded-full bg-[#d9b978] px-5 text-[#04100c] hover:bg-[#e8ca8f]"
                >
                  <Check className="mr-1.5 h-4 w-4" />
                  确认
                </Button>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-[#f5ead4]/45">
                确认只把信保存在本地；在分享弹窗点「生成分享链接 / 更新分享内容」时才会加密上传。
              </p>
            </div>
          </form>
        </Form>
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent className="w-[min(92vw,420px)] rounded-2xl border-[#f0d6a0]/25 bg-[#06130f] text-[#f5ead4]">
          <AlertDialogHeader>
            <AlertDialogTitle>删除这封信？</AlertDialogTitle>
            <AlertDialogDescription className="text-[#f5ead4]/64">
              本地草稿会立即清空；分享链接里的信会在下次点「更新分享内容」时一起移除。删除后无法恢复。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-[#f0d6a0]/25 bg-transparent text-[#f5ead4] hover:bg-[#f0d6a0]/10">
              取消
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#d9b978] text-[#04100c] hover:bg-[#e8ca8f]"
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
    </section>
  );
};

export default LetterComposer;
