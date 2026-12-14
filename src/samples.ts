import type { AppLocale } from "@/constants/i18n";

export const SAMPLE_TEAMS = `powermap
title Карта влияния
company Север
legend on
avatar 40
link supporter color=#1a7f37 style=solid label=сторонник
link blocker color=#cf222e style=dash label=блокер
team front "Front Office" fill=#f6f8fa stroke=#0969da
team back "Back Office" fill=#fef6e7 stroke=#bf8700
ceo [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ gender=m team=front
cfo [Ольга Орлова|Финансовый директор] role=A influence=M action=S attitude=+ gender=f team=front
ops [Пётр Сидоров|Операционный директор] role=D influence=M action=S attitude=0 gender=m team=back
dev [Мария Ким|Руководитель разработки] role=U influence=S action=M attitude=+ gender=f team=back
hr [Анна Белова|HR-директор] role=A influence=S action=U attitude=0 gender=f team=back
ceo -> cfo
ceo -> ops
ceo -> hr
ops -> dev
cfo -supporter-> ceo label=бюджет
dev -blocker-> ops label=релиз
hr -supporter-> ceo label=найм
comms on
`;

type SampleText = {
  title: string;
  company: string;
  supporter: string;
  blocker: string;
  front: string;
  back: string;
  ceo: string;
  cfo: string;
  ops: string;
  dev: string;
  hr: string;
  budget: string;
  release: string;
  hire: string;
};

const SAMPLE_TEXT: Record<Exclude<AppLocale, "ru">, SampleText> = {
  en: {
    title: "Influence map",
    company: "North",
    supporter: "supporter",
    blocker: "blocker",
    front: "Front Office",
    back: "Back Office",
    ceo: "Ivan Petrov|Chief Executive",
    cfo: "Olga Orlova|Finance Director",
    ops: "Pyotr Sidorov|Operations Director",
    dev: "Maria Kim|Head of Engineering",
    hr: "Anna Belova|HR Director",
    budget: "budget",
    release: "release",
    hire: "hiring",
  },
  es: {
    title: "Mapa de influencia",
    company: "Norte",
    supporter: "aliado",
    blocker: "bloqueador",
    front: "Front Office",
    back: "Back Office",
    ceo: "Iván Petrov|Director general",
    cfo: "Olga Orlova|Directora financiera",
    ops: "Piotr Sidorov|Director de operaciones",
    dev: "María Kim|Jefa de desarrollo",
    hr: "Ana Belova|Directora de RR. HH.",
    budget: "presupuesto",
    release: "lanzamiento",
    hire: "contratación",
  },
  zh: {
    title: "影响力地图",
    company: "北方",
    supporter: "支持者",
    blocker: "阻碍者",
    front: "前台",
    back: "后台",
    ceo: "伊万·彼得罗夫|总经理",
    cfo: "奥莉加·奥尔洛娃|财务总监",
    ops: "彼得·西多罗夫|运营总监",
    dev: "玛丽亚·金|研发负责人",
    hr: "安娜·别洛娃|人力资源总监",
    budget: "预算",
    release: "发布",
    hire: "招聘",
  },
  ja: {
    title: "影響マップ",
    company: "ノース",
    supporter: "支援者",
    blocker: "阻害者",
    front: "フロント",
    back: "バックオフィス",
    ceo: "イワン・ペトロフ|最高経営責任者",
    cfo: "オリガ・オルロワ|財務責任者",
    ops: "ピョートル・シドロフ|オペレーション責任者",
    dev: "マリア・キム|開発責任者",
    hr: "アンナ・ベロワ|人事責任者",
    budget: "予算",
    release: "リリース",
    hire: "採用",
  },
  hi: {
    title: "प्रभाव मानचित्र",
    company: "उत्तर",
    supporter: "समर्थक",
    blocker: "बाधक",
    front: "फ्रंट ऑफिस",
    back: "बैक ऑफिस",
    ceo: "इवान पेत्रोव|मुख्य कार्यकारी",
    cfo: "ओल्गा ओरलोवा|वित्त निदेशक",
    ops: "प्योत्र सिदोरोव|संचालन निदेशक",
    dev: "मारिया किम|विकास प्रमुख",
    hr: "अन्ना बेलोवा|एचआर निदेशक",
    budget: "बजट",
    release: "रिलीज़",
    hire: "भर्ती",
  },
  pt: {
    title: "Mapa de influência",
    company: "Norte",
    supporter: "aliado",
    blocker: "bloqueador",
    front: "Front Office",
    back: "Back Office",
    ceo: "Ivan Petrov|Diretor-geral",
    cfo: "Olga Orlova|Diretora financeira",
    ops: "Piotr Sidorov|Diretor de operações",
    dev: "Maria Kim|Chefe de desenvolvimento",
    hr: "Anna Belova|Diretora de RH",
    budget: "orçamento",
    release: "lançamento",
    hire: "contratação",
  },
  de: {
    title: "Einflusskarte",
    company: "Nord",
    supporter: "Unterstützer",
    blocker: "Blockierer",
    front: "Front Office",
    back: "Back Office",
    ceo: "Ivan Petrov|Geschäftsführer",
    cfo: "Olga Orlova|Finanzdirektorin",
    ops: "Pjotr Sidorow|Betriebsleiter",
    dev: "Maria Kim|Entwicklungsleiterin",
    hr: "Anna Belowa|Personalleiterin",
    budget: "Budget",
    release: "Release",
    hire: "Einstellung",
  },
  ar: {
    title: "خريطة التأثير",
    company: "الشمال",
    supporter: "مؤيد",
    blocker: "معرقل",
    front: "المكتب الأمامي",
    back: "المكتب الخلفي",
    ceo: "إيفان بيتروف|المدير العام",
    cfo: "أولغا أورلوفا|المديرة المالية",
    ops: "بيوتر سيدوروف|مدير العمليات",
    dev: "ماريا كيم|رئيسة التطوير",
    hr: "آنا بيلوفا|مديرة الموارد البشرية",
    budget: "الميزانية",
    release: "الإصدار",
    hire: "التوظيف",
  },
};

function sampleFrom(text: SampleText, locale: AppLocale): string {
  return `powermap
locale ${locale}
title ${text.title}
company ${text.company}
legend on
avatar 40
link supporter color=#1a7f37 style=solid label=${text.supporter}
link blocker color=#cf222e style=dash label=${text.blocker}
team front "${text.front}" fill=#f6f8fa stroke=#0969da
team back "${text.back}" fill=#fef6e7 stroke=#bf8700
ceo [${text.ceo}] role=D influence=L action=U attitude=++ gender=m team=front
cfo [${text.cfo}] role=A influence=M action=S attitude=+ gender=f team=front
ops [${text.ops}] role=D influence=M action=S attitude=0 gender=m team=back
dev [${text.dev}] role=U influence=S action=M attitude=+ gender=f team=back
hr [${text.hr}] role=A influence=S action=U attitude=0 gender=f team=back
ceo -> cfo
ceo -> ops
ceo -> hr
ops -> dev
cfo -supporter-> ceo label=${text.budget}
dev -blocker-> ops label=${text.release}
hr -supporter-> ceo label=${text.hire}
comms on
`;
}

/** Текст примера на языке оболочки. Русский — исходная схема SAMPLE_TEAMS. */
export function sampleSource(locale: AppLocale): string {
  if (locale === "ru") return SAMPLE_TEAMS;
  return sampleFrom(SAMPLE_TEXT[locale], locale);
}

export const SAMPLE_MIN = `powermap
title Минимум
ceo [Анна Смирнова|Генеральный директор] role=D influence=L action=U attitude=++ gender=f
cfo [Илья Ковалёв|Финансовый директор] role=A influence=M action=S attitude=+ gender=m
ceo -> cfo
cfo -supporter-> ceo label=отчёт
`;
