/**
 * Подписи легенды и таблицы коммуникаций для локали документа.
 * Русский совпадает с прежними строками рендера, чтобы не сдвигать раскладку.
 */
import { isAppLocale, type AppLocale } from "@/constants/i18n";

type Phrase = Record<AppLocale, string>;

function p(
  en: string,
  ru: string,
  es: string,
  zh: string,
  ja: string,
  hi: string,
  pt: string,
  de: string,
  ar: string,
): Phrase {
  return { en, ru, es, zh, ja, hi, pt, de, ar };
}

const COLUMN: Record<string, Phrase> = {
  roles: p("Roles", "Роли", "Roles", "角色", "役割", "भूमिकाएँ", "Papéis", "Rollen", "الأدوار"),
  influence: p("Influence", "Влияние", "Influencia", "影响力", "影響力", "प्रभाव", "Influência", "Einfluss", "التأثير"),
  action: p("Action", "Действие", "Acción", "行动", "行動", "कार्रवाई", "Ação", "Handlung", "الإجراء"),
  attitude: p("Attitude", "Отношение", "Actitud", "态度", "態度", "रवैया", "Atitude", "Haltung", "الموقف"),
  counterpart: p("Counterpart", "Визави", "Contraparte", "对接人", "相手", "प्रतिपक्ष", "Contraparte", "Counterpart", "الطرف المقابل"),
  otherCompany: p("Other company", "Другая компания", "Otra empresa", "另一家公司", "別の会社", "दूसरी कंपनी", "Outra empresa", "Anderes Unternehmen", "شركة أخرى"),
  links: p("Links", "Связи", "Vínculos", "关系", "関係", "संबंध", "Ligações", "Verbindungen", "الروابط"),
  teamless: p("No team", "Без команды", "Sin equipo", "无团队", "チームなし", "टीम नहीं", "Sem equipe", "Kein Team", "بدون فريق"),
  company: p("Company", "Компания", "Empresa", "公司", "会社", "कंपनी", "Empresa", "Unternehmen", "الشركة"),
  roleColumn: p("Role", "Роль", "Rol", "角色", "役割", "भूमिका", "Papel", "Rolle", "الدور"),
  comments: p("Comments", "Комментарии", "Comentarios", "备注", "コメント", "टिप्पणियाँ", "Comentários", "Kommentare", "تعليقات"),
  whoContacts: p("Who contacts", "Кто контактирует", "Quién contacta", "谁来联系", "誰が連絡", "कौन संपर्क करता है", "Quem contacta", "Wer kontaktiert", "من يتواصل"),
  whenContacts: p("When they contact", "Когда контактирует", "Cuándo contacta", "何时联系", "いつ連絡", "कब संपर्क करता है", "Quando contacta", "Wann Kontakt", "متى يتواصل"),
  legend: p("Legend", "Легенда", "Leyenda", "图例", "凡例", "संकेत", "Legenda", "Legende", "وسيلة الإيضاح"),
  sheetComms: p("Communications", "Коммуникации", "Comunicaciones", "沟通", "コミュニケーション", "संचार", "Comunicações", "Kommunikation", "التواصل"),
};

const CODE: Record<string, Phrase> = {
  "role:E": p("Endorser", "Endorser", "Patrocinador", "支持者", "後援者", "समर्थक", "Patrocinador", "Förderer", "الراعي"),
  "role:D": p("Decider", "Decider", "Decisor", "决策者", "決定者", "निर्णायक", "Decisor", "Entscheider", "صاحب القرار"),
  "role:A": p("Assessor", "Assessor", "Evaluador", "评估者", "評価者", "आकलनकर्ता", "Avaliador", "Bewerter", "المقيّم"),
  "role:U": p("User", "User", "Usuario", "使用者", "利用者", "उपयोगकर्ता", "Utilizador", "Nutzer", "المستخدم"),
  "role:C": p("Coach", "Coach", "Coach", "教练", "コーチ", "कोच", "Coach", "Coach", "المرشد"),
  "influence:L": p("Large", "Large", "Alta", "高", "大", "अधिक", "Alta", "Groß", "كبير"),
  "influence:M": p("Medium", "Medium", "Media", "中", "中", "मध्यम", "Média", "Mittel", "متوسط"),
  "influence:S": p("Small", "Small", "Baja", "低", "小", "कम", "Baixa", "Klein", "صغير"),
  "action:U": p("Urgent", "Urgent", "Urgente", "紧急", "緊急", "तत्काल", "Urgente", "Dringend", "عاجل"),
  "action:S": p("Significant", "Significant", "Significativa", "重要", "重要", "महत्वपूर्ण", "Significativa", "Bedeutend", "مهم"),
  "action:M": p("Modest", "Modest", "Modesta", "有限", "控えめ", "सामान्य", "Modesta", "Gering", "محدود"),
  "attitude:++": p("Enthusiastic", "Enthusiastic", "Entusiasta", "热情", "熱心", "उत्साही", "Entusiasta", "Begeistert", "متحمس"),
  "attitude:+": p("Positive", "Positive", "Positiva", "积极", "前向き", "सकारात्मक", "Positiva", "Positiv", "إيجابي"),
  "attitude:0": p("Neutral", "Neutral", "Neutral", "中立", "中立", "तटस्थ", "Neutra", "Neutral", "محايد"),
  "attitude:-": p("Negative", "Negative", "Negativa", "消极", "否定的", "नकारात्मक", "Negativa", "Negativ", "سلبي"),
  "attitude:--": p("Hostile", "Hostile", "Hostil", "敌对", "敵対的", "विरोधी", "Hostil", "Feindselig", "معادٍ"),
};

const COMMS: Phrase[] = [
  p("Employee", "Сотрудник", "Persona", "员工", "社員", "कर्मचारी", "Pessoa", "Person", "الموظف"),
  p("Manager", "Руководитель", "Jefe", "上级", "上司", "प्रबंधक", "Gestor", "Vorgesetzte", "المدير"),
  p("Contacts", "Контакты", "Contactos", "联系", "連絡", "संपर्क", "Contactos", "Kontakte", "جهات الاتصال"),
  p("Links", "Связи", "Vínculos", "关系", "関係", "संबंध", "Ligações", "Verbindungen", "الروابط"),
];

function localeOf(value: string | undefined): AppLocale | null {
  if (!value || !isAppLocale(value) || value === "ru") return null;
  return value;
}

export function legendTitle(locale: string | undefined, key: string, fallback: string): string {
  const code = localeOf(locale);
  if (!code) return fallback;
  return COLUMN[key]?.[code] ?? fallback;
}

/** Подпись на языке интерфейса, включая русский (холст для ru оставляет fallback). */
export function legendPhrase(locale: string | undefined, key: string, fallback: string): string {
  if (!locale || !isAppLocale(locale)) return fallback;
  return COLUMN[key]?.[locale] ?? fallback;
}

/** Расшифровка кода шкалы на языке интерфейса, включая русский. */
export function legendCodePhrase(
  locale: string | undefined,
  axis: string,
  code: string,
  fallback: string,
): string {
  if (!locale || !isAppLocale(locale)) return fallback;
  return CODE[`${axis}:${code}`]?.[locale] ?? fallback;
}

/** Заголовки таблицы коммуникаций на языке интерфейса. */
export function commsHeadersFor(locale: string | undefined): string[] {
  if (!locale || !isAppLocale(locale)) return COMMS.map((row) => row.ru);
  return COMMS.map((row) => row[locale]);
}

export function legendCodeName(
  locale: string | undefined,
  axis: string,
  code: string,
  fallback: string,
): string {
  const loc = localeOf(locale);
  if (!loc) return fallback;
  return CODE[`${axis}:${code}`]?.[loc] ?? fallback;
}

export function commsHeaders(locale: string | undefined, fallback: readonly string[]): string[] {
  const code = localeOf(locale);
  if (!code) return [...fallback];
  return COMMS.map((row, i) => row[code] ?? fallback[i] ?? "");
}

export function teamlessCaption(locale: string | undefined, fallback: string): string {
  return legendTitle(locale, "teamless", fallback);
}
