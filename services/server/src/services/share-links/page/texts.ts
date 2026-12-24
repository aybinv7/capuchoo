import type { ClosedReason } from "../open-link";
import type { PageLanguage } from "./language";

/** A page that gives nothing: why, and what to do about it. */
interface ClosedText {
  title: string;
  text: string;
}

export interface PageTexts {
  forAndroid: string;
  download: string;
  version: string;
  size: string;
  date: string;
  needs: string;
  needsValue: (release: string) => string;
  install: string;
  notes: string;
  notForIphone: string;
  worksUntil: (date: string) => string;
  closed: Record<ClosedReason | "busy" | "failed", ClosedText>;
}

export const PAGE_TEXTS: Record<PageLanguage, PageTexts> = {
  en: {
    forAndroid: "App for Android",
    download: "Download",
    version: "Version",
    size: "Size",
    date: "Published",
    needs: "Needs",
    needsValue: (release) => `Android ${release} or newer`,
    install:
      "Open the file when it has downloaded. If Android asks, allow your browser to install apps, then go back and tap Install.",
    notes: "What’s new",
    notForIphone: "This app is for Android. Open this link on an Android phone to install it.",
    worksUntil: (date) => `This link works until ${date}.`,
    closed: {
      unknown: {
        title: "This link doesn’t work",
        text: "Check that you copied all of it, or ask the person who sent it for a new one.",
      },
      expired: {
        title: "This link has expired",
        text: "Ask the person who sent it for a new one.",
      },
      turned_off: {
        title: "This link was turned off",
        text: "Ask the person who sent it for a new one.",
      },
      unavailable: {
        title: "Nothing to download right now",
        text: "The link is fine, but no version is available at the moment. Try again later.",
      },
      busy: { title: "Too many visits at once", text: "Wait a minute, then open the link again." },
      failed: { title: "Something went wrong", text: "Try again in a few minutes." },
    },
  },
  fr: {
    forAndroid: "Application pour Android",
    download: "Télécharger",
    version: "Version",
    size: "Taille",
    date: "Publiée le",
    needs: "Nécessite",
    needsValue: (release) => `Android ${release} ou plus récent`,
    install:
      "Ouvrez le fichier une fois téléchargé. Si Android le demande, autorisez votre navigateur à installer des applications, puis revenez en arrière et appuyez sur Installer.",
    notes: "Nouveautés",
    notForIphone:
      "Cette application est pour Android. Ouvrez ce lien sur un téléphone Android pour l’installer.",
    worksUntil: (date) => `Ce lien fonctionne jusqu’au ${date}.`,
    closed: {
      unknown: {
        title: "Ce lien ne fonctionne pas",
        text: "Vérifiez que vous l’avez copié en entier, ou demandez-en un nouveau à la personne qui vous l’a envoyé.",
      },
      expired: {
        title: "Ce lien a expiré",
        text: "Demandez-en un nouveau à la personne qui vous l’a envoyé.",
      },
      turned_off: {
        title: "Ce lien a été désactivé",
        text: "Demandez-en un nouveau à la personne qui vous l’a envoyé.",
      },
      unavailable: {
        title: "Rien à télécharger pour le moment",
        text: "Le lien est bon, mais aucune version n’est disponible actuellement. Réessayez plus tard.",
      },
      busy: {
        title: "Trop de visites en même temps",
        text: "Attendez une minute, puis rouvrez le lien.",
      },
      failed: { title: "Une erreur est survenue", text: "Réessayez dans quelques minutes." },
    },
  },
  ar: {
    forAndroid: "تطبيق لأندرويد",
    download: "تنزيل",
    version: "الإصدار",
    size: "الحجم",
    date: "تاريخ النشر",
    needs: "يتطلب",
    needsValue: (release) => `أندرويد ${release} أو أحدث`,
    install:
      "افتح الملف بعد اكتمال التنزيل. إذا طلب منك أندرويد ذلك، فاسمح لمتصفحك بتثبيت التطبيقات، ثم ارجع واضغط على «تثبيت».",
    notes: "ما الجديد",
    notForIphone: "هذا التطبيق مخصص لأندرويد. افتح هذا الرابط على هاتف أندرويد لتثبيته.",
    worksUntil: (date) => `يعمل هذا الرابط حتى ${date}.`,
    closed: {
      unknown: {
        title: "هذا الرابط لا يعمل",
        text: "تأكد من أنك نسخته كاملًا، أو اطلب رابطًا جديدًا ممن أرسله إليك.",
      },
      expired: {
        title: "انتهت صلاحية هذا الرابط",
        text: "اطلب رابطًا جديدًا ممن أرسله إليك.",
      },
      turned_off: {
        title: "تم إيقاف هذا الرابط",
        text: "اطلب رابطًا جديدًا ممن أرسله إليك.",
      },
      unavailable: {
        title: "لا يوجد ما يمكن تنزيله حاليًا",
        text: "الرابط سليم، لكن لا يتوفر أي إصدار في الوقت الحالي. حاول مرة أخرى لاحقًا.",
      },
      busy: { title: "زيارات كثيرة في وقت واحد", text: "انتظر دقيقة ثم افتح الرابط من جديد." },
      failed: { title: "حدث خطأ ما", text: "حاول مرة أخرى بعد بضع دقائق." },
    },
  },
};
