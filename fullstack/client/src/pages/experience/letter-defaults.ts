import {
  LETTER_MAX_BODY,
  LETTER_MAX_SALUTATION,
  LETTER_MAX_SIGNATURE,
  LETTER_RECIPIENTS,
  isLetterRecipient,
  type LetterContent,
  type LetterRecipient,
} from '@shared/api.interface';

type LetterTemplate = Omit<LetterContent, 'recipient'>;

export const formatLetterBody = (body: string): string =>
  body
    .split('\n')
    .map(line => {
      const content = line.replace(/^[\u3000\s]+/u, '').trimEnd();
      return content ? `\u3000\u3000${content}` : '';
    })
    .join('\n');

export const LETTER_TEMPLATES: Record<LetterRecipient, LetterTemplate> = {
  self: {
    salutation: '亲爱的老己：',
    body: '平时总是习惯把温柔和耐心留给别人，今天圣诞节，就名正言顺地偏心一下自己，今晚就准许自己什么都不想，喝杯热饮，听首喜欢的歌，把这一年的疲惫都放下。你已经很棒了，圣诞快乐！',
    signature: '——爱你老己',
  },
  friend: {
    salutation: '亲爱的朋友：',
    body: '天气越来越冷啦，希望你每天都能吃好喝好，少一点烦恼，多一点快乐。有空随时约饭，圣诞快乐！',
    signature: '——快乐搭子',
  },
  family: {
    salutation: '亲爱的家人：',
    body: '街上到处都亮起了圣诞灯，虽然咱们平时不过洋节，但借着这个热闹的日子，还是想跟你们说声想念。最近降温厉害，在家里一定要注意保暖，按时吃饭，照顾好身体。平平安安就是最好的礼物，圣诞快乐！',
    signature: '——永远爱你们',
  },
  lover: {
    salutation: '亲爱的宝宝：',
    body: '圣诞节对我来说其实没什么特别的，唯一的意义就是又多了一个可以光明正大地给你送礼物、说情话的借口。谢谢你一直陪在我身边，把平平淡淡的日子变得这么甜。今天也要开心，圣诞快乐，我爱你。',
    signature: '——你的圣诞老人',
  },
};

export const createDefaultLetter = (recipient: LetterRecipient): LetterContent => ({
  recipient,
  ...LETTER_TEMPLATES[recipient],
  body: formatLetterBody(LETTER_TEMPLATES[recipient].body),
});

export const createInitialLetterDrafts = (
  initial?: LetterContent | null,
): Record<LetterRecipient, LetterContent> => {
  const drafts = {} as Record<LetterRecipient, LetterContent>;
  for (const recipient of LETTER_RECIPIENTS) {
    drafts[recipient] = createDefaultLetter(recipient);
  }
  if (initial && isLetterRecipient(initial.recipient)) {
    drafts[initial.recipient] = {
      ...initial,
      body: formatLetterBody(initial.body),
    };
  }
  return drafts;
};

export const isLetterContent = (value: unknown): value is LetterContent => {
  if (!value || typeof value !== 'object') return false;
  const letter = value as Partial<LetterContent>;
  if (typeof letter.recipient !== 'string' || !isLetterRecipient(letter.recipient)) {
    return false;
  }
  if (
    typeof letter.salutation !== 'string' ||
    typeof letter.body !== 'string' ||
    typeof letter.signature !== 'string'
  ) {
    return false;
  }
  return (
    letter.salutation.trim().length > 0 &&
    letter.salutation.length <= LETTER_MAX_SALUTATION &&
    letter.body.trim().length > 0 &&
    letter.body.length <= LETTER_MAX_BODY &&
    letter.signature.trim().length > 0 &&
    letter.signature.length <= LETTER_MAX_SIGNATURE
  );
};

export const letterFingerprint = (letter: LetterContent | null): string => {
  if (!letter) return '';
  return JSON.stringify([
    letter.recipient,
    letter.salutation,
    formatLetterBody(letter.body),
    letter.signature,
  ]);
};

export const getLetterConvergenceName = (letter: LetterContent): string => {
  const name = letter.salutation.replace(/[:：]\s*$/u, '').trim();
  return name || '冬日来信';
};
