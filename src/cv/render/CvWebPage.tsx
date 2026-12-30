import type { CvContent, Lang, Profile } from "../schema";
import { type ContactItem, displayName, photoVisible, visibleContacts } from "../text";
import { LABELS, printableSections, themeStyle } from "./shared";
import { Address, ExternalLink, WEB_LABELS } from "./web-common";
import { WebSection } from "./web-sections";

export type WebLinks = {
  /** Địa chỉ tải bản PDF công khai. */
  pdfHref: string;
  /** Các bản dịch đang công khai của cùng CV, gồm cả bản hiện tại. */
  languages: { lang: Lang; href: string; current: boolean }[];
};

export type CvWebPageProps = {
  profile: Profile;
  content: CvContent;
  lang: Lang;
  photoUrl: string | null;
  links: WebLinks;
  updatedAt: number;
};

/**
 * Trang công khai cho nhà tuyển dụng: HTML thuần, không có JavaScript. Các mẫu dùng chung
 * cây HTML này, khác nhau ở web.css. Cỡ chữ và giãn cách của bản A4 cố ý không áp dụng ở
 * đây: chúng dùng để ép vừa trang in, còn trên màn hình thì chữ phải đủ lớn để đọc.
 */
export function CvWebPage({ profile, content, lang, photoUrl, links, updatedAt }: CvWebPageProps) {
  const { template, font } = content.theme;
  const contacts = visibleContacts(profile, content, lang, "web");
  const photo = photoUrl && photoVisible(profile, content, "web") ? photoUrl : null;
  const headline = content.headline.trim();

  return (
    <div className="web" lang={lang} data-template={template} data-font={font} style={themeStyle(content)}>
      <main>
        <header className="web-head">
          <div
            className="web-wrap web-head-in"
            data-photo={photo ? "yes" : "no"}
            data-langs={links.languages.length > 1 ? "yes" : "no"}
          >
            <div className="web-id">
              <h1 className="web-name">{displayName(profile, lang)}</h1>
              {headline && <p className="web-headline">{headline}</p>}
            </div>
            {photo && (
              <div className="web-photo">
                <img src={photo} alt={WEB_LABELS[lang].photo} />
              </div>
            )}
            <div className="web-reach">
              {contacts.length > 0 && (
                <ul className="web-contacts" aria-label={LABELS[lang].contact}>
                  {contacts.map((item, index) => (
                    <li key={index}>
                      <Contact item={item} lang={lang} />
                    </li>
                  ))}
                </ul>
              )}
              <a className="web-pdf" href={links.pdfHref} download>
                {WEB_LABELS[lang].pdf}
              </a>
            </div>
            <Languages items={links.languages} label={WEB_LABELS[lang].languages} />
          </div>
        </header>
        <div className="web-wrap web-sections">
          {printableSections(content).map((section) => (
            <WebSection key={section.id} section={section} lang={lang} />
          ))}
        </div>
      </main>
      <footer className="web-wrap web-foot">
        <p>
          {WEB_LABELS[lang].updated} <UpdatedDate time={updatedAt} lang={lang} />
        </p>
      </footer>
    </div>
  );
}

function Contact({ item, lang }: { item: ContactItem; lang: Lang }) {
  if (item.key === "link" && item.href) return <ExternalLink href={item.href} lang={lang} />;
  if (item.href)
    return (
      <a href={item.href}>
        <span>
          <Address text={item.text} />
        </span>
      </a>
    );
  return <span>{item.key === "dob" ? `${LABELS[lang].dob}: ${item.text}` : item.text}</span>;
}

const LANGUAGE_NAMES: Record<Lang, string> = { vi: "Tiếng Việt", en: "English" };

function Languages({ items, label }: { items: WebLinks["languages"]; label: string }) {
  if (items.length < 2) return null;
  return (
    <nav className="web-langs" aria-label={label}>
      {items.map(({ lang, href, current }) => (
        <a
          key={lang}
          href={href}
          hrefLang={lang}
          lang={lang}
          aria-label={LANGUAGE_NAMES[lang]}
          aria-current={current ? "page" : undefined}
        >
          {lang.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}

/** Tính theo giờ Việt Nam để ngày không lệch khi máy dựng trang đặt múi giờ khác. */
const DATE_FORMAT: Record<Lang, Intl.DateTimeFormat> = {
  vi: new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }),
  en: new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  }),
};

function UpdatedDate({ time, lang }: { time: number; lang: Lang }) {
  const date = new Date(time);
  return <time dateTime={date.toISOString()}>{DATE_FORMAT[lang].format(date)}</time>;
}
