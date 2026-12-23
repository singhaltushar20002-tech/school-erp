import type { NotificationEvent } from '~/modules/settings/settings.types';
import type { Locale } from '~/shared/locale/locales';

export type TemplateLocale = Locale;
export type TemplateChannel = 'inApp' | 'email';

export interface TemplateText {
  subject: string;
  body: string;
}

/**
 * The code defaults for each notification (PRD 6.13), in every language
 * of `LOCALES`. Variables are `{name}`; a school overrides any of them per
 * channel and language in `notification_templates`.
 */
export const DEFAULT_TEMPLATES: Record<
  NotificationEvent,
  Record<TemplateLocale, TemplateText>
> = {
  absent: {
    en: {
      subject: '{student_name} was absent today',
      body: '{student_name} ({class_name}) was marked absent on {date}.',
    },
    hi: {
      subject: '{student_name} आज अनुपस्थित रहे',
      body: '{student_name} ({class_name}) को {date} को अनुपस्थित दर्ज किया गया।',
    },
  },
  feeDue: {
    en: {
      subject: 'Fees due for {student_name}',
      body: '{student_name} has {amount} in fees due since {due_date}. Please pay at the school office or online.',
    },
    hi: {
      subject: '{student_name} की फ़ीस बकाया है',
      body: '{student_name} की {due_date} से {amount} फ़ीस बकाया है। कृपया विद्यालय कार्यालय में या ऑनलाइन भुगतान करें।',
    },
  },
  paymentReceived: {
    en: {
      subject: 'Payment received: {amount}',
      body: 'We received {amount} (receipt {receipt_number}) for {student_name}. Thank you.',
    },
    hi: {
      subject: 'भुगतान प्राप्त हुआ: {amount}',
      body: '{student_name} के लिए {amount} प्राप्त हुए (रसीद {receipt_number})। धन्यवाद।',
    },
  },
  collectionOpened: {
    en: {
      subject: '{title}: {amount} for {student_name}',
      body: '{title} for {student_name}: {amount}, due by {due_date}. Join or pay in the parent portal, or pay at the school office.',
    },
    hi: {
      subject: '{title}: {student_name} के लिए {amount}',
      body: '{student_name} के लिए {title}: {amount}, {due_date} तक देय। अभिभावक पोर्टल में शामिल हों या भुगतान करें, या विद्यालय कार्यालय में भुगतान करें।',
    },
  },
  walletTopup: {
    en: {
      subject: 'Canteen top-up: {amount}',
      body: "{amount} added to {student_name}'s canteen balance. Balance now {balance}.",
    },
    hi: {
      subject: 'कैंटीन रिचार्ज: {amount}',
      body: '{student_name} के कैंटीन बैलेंस में {amount} जोड़े गए। अब बैलेंस {balance} है।',
    },
  },
  canteenPurchase: {
    en: {
      subject: '{student_name} spent {amount} at the canteen',
      body: '{student_name} bought {items} for {amount}. Balance left {balance}.',
    },
    hi: {
      subject: '{student_name} ने कैंटीन में {amount} खर्च किए',
      body: '{student_name} ने {amount} में {items} लिया। बचा बैलेंस {balance}।',
    },
  },
  walletLow: {
    en: {
      subject: "{student_name}'s canteen balance is low",
      body: "{student_name}'s canteen balance is {balance}. Top it up in the parent portal or at the school office.",
    },
    hi: {
      subject: '{student_name} का कैंटीन बैलेंस कम है',
      body: '{student_name} का कैंटीन बैलेंस {balance} है। अभिभावक पोर्टल या विद्यालय कार्यालय में रिचार्ज करें।',
    },
  },
  homeworkSet: {
    en: {
      subject: 'New {subject} homework for {student_name}',
      body: '{title}. Due {due_date}. See it in the parent portal.',
    },
    hi: {
      subject: '{student_name} के लिए {subject} का नया गृहकार्य',
      body: '{title}। जमा करने की तिथि {due_date}। अभिभावक पोर्टल में देखें।',
    },
  },
  materialPosted: {
    en: {
      subject: 'New {subject} study material for {student_name}',
      body: '{title}. Download it in the parent portal.',
    },
    hi: {
      subject: '{student_name} के लिए {subject} की नई अध्ययन सामग्री',
      body: '{title}। अभिभावक पोर्टल से डाउनलोड करें।',
    },
  },
  homeworkChecked: {
    en: {
      subject: "{student_name}'s homework was checked",
      body: '{title}{grade}: the teacher has checked it. See the comments in the parent portal.',
    },
    hi: {
      subject: '{student_name} का गृहकार्य जाँचा गया',
      body: '{title}{grade}: शिक्षक ने जाँच लिया है। टिप्पणियाँ अभिभावक पोर्टल में देखें।',
    },
  },
  quizPublished: {
    en: {
      subject: 'New {subject} {kind} for {student_name}',
      body: '{title}: open from {opens} to {closes}. Take it in the parent portal.',
    },
    hi: {
      subject: '{student_name} के लिए {subject} की नई {kind}',
      body: '{title}: {opens} से {closes} तक खुली है। अभिभावक पोर्टल में दें।',
    },
  },
  quizResult: {
    en: {
      subject: "{student_name}'s result: {title}",
      body: '{student_name} scored {score} out of {total} in {title}.',
    },
    hi: {
      subject: '{student_name} का परिणाम: {title}',
      body: '{student_name} ने {title} में {total} में से {score} अंक प्राप्त किए।',
    },
  },
  olympiadPublished: {
    en: {
      subject: '{title} for {student_name}: register by {deadline}',
      body: '{organiser} {title} on {exam_date}. Fee: {fee}. Register {student_name} by {deadline} in the parent portal, where you can also see the syllabus and sample papers.',
    },
    hi: {
      subject: '{student_name} के लिए {title}: {deadline} तक पंजीकरण करें',
      body: '{organiser} की {title} {exam_date} को। शुल्क: {fee}। {student_name} का पंजीकरण {deadline} तक अभिभावक पोर्टल में करें, जहाँ पाठ्यक्रम और नमूना प्रश्नपत्र भी देख सकते हैं।',
    },
  },
  olympiadCancelled: {
    en: {
      subject: '{title} is cancelled',
      body: '{title}, which {student_name} was registered for, is cancelled: {reason}. Any unpaid fee bill has been cancelled.',
    },
    hi: {
      subject: '{title} रद्द हो गई है',
      body: '{title}, जिसके लिए {student_name} पंजीकृत था/थी, रद्द हो गई है: {reason}। बकाया शुल्क बिल रद्द कर दिया गया है।',
    },
  },
  diaryPosted: {
    en: {
      subject: 'Diary note for {student_name}: {title}',
      body: '{author} wrote in the school diary: {title}. Read it and sign it as seen in the parent portal.',
    },
    hi: {
      subject: '{student_name} के लिए डायरी नोट: {title}',
      body: '{author} ने स्कूल डायरी में लिखा: {title}। अभिभावक पोर्टल में पढ़ें और देखा हुआ चिह्नित करें।',
    },
  },
  diaryReply: {
    en: {
      subject: 'Reply from {parent} about {student_name}',
      body: '{parent} replied to your diary note "{title}".',
    },
    hi: {
      subject: '{student_name} के बारे में {parent} का जवाब',
      body: '{parent} ने आपके डायरी नोट "{title}" का जवाब दिया।',
    },
  },
  resultPublished: {
    en: {
      subject: '{result_name} results are out',
      body: "{student_name}'s {result_name} result has been published.",
    },
    hi: {
      subject: '{result_name} का परिणाम घोषित हो गया है',
      body: '{student_name} का {result_name} परिणाम प्रकाशित कर दिया गया है।',
    },
  },
  noticePublished: {
    en: { subject: 'Notice: {title}', body: '{summary}' },
    hi: { subject: 'सूचना: {title}', body: '{summary}' },
  },
};

/** Replaces `{name}` with `vars.name` (unknown names stay as written). */
export function render(
  text: string,
  vars: Record<string, string | number>,
): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in vars ? String(vars[name]) : whole,
  );
}
