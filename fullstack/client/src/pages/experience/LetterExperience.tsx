import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowDown } from 'lucide-react';

import {
  LETTER_RECIPIENT_LABELS,
  type LetterContent,
} from '@shared/api.interface';
import { Button } from '@client/src/components/ui/button';

import { formatLetterBody } from './letter-defaults';

interface LetterExperienceProps {
  letter: LetterContent;
  onAccept: () => void;
}

const LetterExperience = ({ letter, onAccept }: LetterExperienceProps) => {
  const [opened, setOpened] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setOpened(true), 720);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(onAccept, 680);
    return () => window.clearTimeout(timer);
  }, [leaving, onAccept]);

  return (
    <motion.section
      aria-label="冬日来信"
      className="fixed inset-0 z-[45] flex flex-col overflow-hidden bg-[#04100c] px-4 py-6 text-[#f5ead4] sm:px-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={{ duration: leaving ? 0.6 : 0.9, ease: 'easeInOut' }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_18%,rgba(240_214_160_0.13),transparent_46%),radial-gradient(circle_at_50%_88%,rgba(88_155_126_0.12),transparent_54%)]" />

      <div className="relative mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col justify-center">
        <p className="text-center text-[10px] tracking-[0.42em] text-[#f0d6a0]/55">
          A LETTER IN THE AURORA
        </p>
        <h2 className="mt-2 text-center font-['Ma_Shan_Zheng','Songti_SC',serif] text-2xl text-[#f0d6a0] sm:text-3xl">
          一封冬日来信
        </h2>

        <div className="relative mt-6 flex min-h-0 items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute bottom-[8%] h-40 w-[min(84vw,32rem)] rounded-[50%] bg-[#0b1d16] shadow-[0_20px_60px_rgba(0_0_0_0.55)]"
          />
          <motion.div
            aria-hidden="true"
            className="absolute bottom-[14%] z-0 h-32 w-[min(82vw,30rem)] overflow-hidden rounded-b-2xl border border-[#f0d6a0]/24 bg-[#0b1c15]"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: opened ? 1 : 0.7, scale: opened ? 1 : 0.94 }}
            transition={{ duration: 1.2, ease: 'easeOut' }}
          >
            <motion.div
              className="absolute inset-x-0 top-0 h-24 origin-top border-b border-[#f0d6a0]/20 bg-[#0e241b]"
              initial={{ rotateX: 0 }}
              animate={{ rotateX: opened ? 168 : 0 }}
              transition={{ duration: 1.15, delay: 0.25, ease: 'easeInOut' }}
              style={{ transformPerspective: 900 }}
            />
            <div className="absolute inset-x-0 bottom-0 flex justify-center pb-3 text-[10px] tracking-[0.3em] text-[#f0d6a0]/38">
              FOR YOU
            </div>
          </motion.div>

          <motion.div
            className="relative z-10 w-full"
            initial={{ y: 96, opacity: 0, scale: 0.97 }}
            animate={{
              y: opened ? 0 : 96,
              opacity: opened ? 1 : 0,
              scale: opened ? 1 : 0.97,
            }}
            transition={{ duration: 1.5, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <article className="mx-auto flex max-h-[58vh] w-full flex-col overflow-hidden rounded-2xl border border-[#f0d6a0]/28 bg-[#f7efdc] text-[#2c2418] shadow-[0_28px_90px_rgba(0_0_0_0.48)] sm:max-h-[60vh]">
              <div className="flex items-center justify-between border-b border-[#2c2418]/10 px-5 py-3 text-[10px] tracking-[0.22em] text-[#2c2418]/52 sm:px-7">
                <span>冬日来信</span>
                <span>{LETTER_RECIPIENT_LABELS[letter.recipient]}</span>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-8 sm:py-7">
                <p className="font-['Songti_SC','Ma_Shan_Zheng',serif] text-lg leading-8 text-[#2c2418]">
                  {letter.salutation}
                </p>
                <p className="mt-4 whitespace-pre-wrap break-words font-['Songti_SC',serif] text-[15px] leading-8 text-[#2c2418]/86">
                  {formatLetterBody(letter.body)}
                </p>
                <p className="mt-6 whitespace-pre-wrap break-words text-right font-['Songti_SC',serif] text-[15px] leading-7 text-[#2c2418]/72">
                  {letter.signature}
                </p>
              </div>
            </article>
          </motion.div>
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-2xl pt-4">
        <p className="mb-3 text-center text-[11px] leading-relaxed text-[#f5ead4]/48">
          收下这封信，让名字落进今夜的极光。
        </p>
        <Button
          type="button"
          disabled={leaving}
          aria-label="收下这封信"
          className="h-12 w-full rounded-full bg-[#d9b978] text-[#04100c] hover:bg-[#e8ca8f] disabled:opacity-60"
          onClick={() => setLeaving(true)}
        >
          {leaving ? (
            '正在收下…'
          ) : (
            <>
              收下
              <ArrowDown className="ml-1.5 h-4 w-4" />
            </>
          )}
        </Button>
      </div>
    </motion.section>
  );
};

export default LetterExperience;
