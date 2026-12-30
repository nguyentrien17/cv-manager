import { type CvContent, type Entry, isTwoColumn, type Lang, type Profile, type Section, type SubEntry } from "../schema";
import { displayName, photoVisible, prettyUrl, type Surface, visibleContacts } from "../text";
import { LABELS, paragraphs, printableSections, Rich, themeStyle } from "./shared";

export type CvDocumentProps = {
  profile: Profile;
  content: CvContent;
  lang: Lang;
  /** "pdf": đủ thông tin cá nhân. "web": bỏ mục chỉ dành cho bản nộp riêng. */
  surface: Surface;
  photoUrl: string | null;
};

/**
 * CV khổ A4. Dùng chung cho khung xem trước trong trang quản trị và cho tệp PDF,
 * nên thứ nhìn thấy khi sửa chính là thứ được in ra.
 *
 * Thứ tự trong DOM là thứ tự chữ trong PDF: họ tên, liên hệ, nội dung chính rồi
 * mới tới cột phụ. Phần mềm lọc hồ sơ (ATS) đọc theo thứ tự này.
 */
export function CvDocument({ profile, content, lang, surface, photoUrl }: CvDocumentProps) {
  const { template, density } = content.theme;
  const sections = printableSections(content);
  const twoColumns = isTwoColumn(template);
  const main = twoColumns ? sections.filter((s) => s.area === "main") : sections;
  const side = twoColumns ? sections.filter((s) => s.area === "side") : [];
  const contacts = visibleContacts(profile, content, lang, surface);
  const photo =
    photoUrl && photoVisible(profile, content, surface) ? (
      <img className="cv-photo" src={photoUrl} alt="" />
    ) : null;

  return (
    <article
      className="cv"
      lang={lang}
      data-template={template}
      data-density={density}
      data-photo={photo ? "yes" : "no"}
      style={themeStyle(content)}
    >
      {twoColumns && <div className="cv-side-bg" />}
      <div className="cv-inner">
        <header className="cv-head">
          {!twoColumns && photo}
          <div className="cv-id">
            <h1 className="cv-name">{displayName(profile, lang)}</h1>
            {content.headline && <p className="cv-headline">{content.headline}</p>}
            {contacts.length > 0 && (
              <ul className="cv-contacts">
                {contacts.map((item, index) => (
                  <li key={index}>
                    <span className="cv-contact">
                      {item.key === "dob" && `${LABELS[lang].dob}: `}
                      {item.href ? <a href={item.href}>{item.text}</a> : item.text}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </header>
        <div className="cv-main">
          {main.map((section) => (
            <SectionBlock key={section.id} section={section} lang={lang} />
          ))}
        </div>
        {twoColumns && (
          <div className="cv-side">
            {photo}
            {side.map((section) => (
              <SectionBlock key={section.id} section={section} lang={lang} />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

function SectionBlock({ section, lang }: { section: Section; lang: Lang }) {
  return (
    <section className="cv-section" data-kind={section.kind}>
      {section.title && <h2 className="cv-h2">{section.title}</h2>}
      <SectionBody section={section} lang={lang} />
    </section>
  );
}

function SectionBody({ section, lang }: { section: Section; lang: Lang }) {
  switch (section.kind) {
    case "text":
      return paragraphs(section.text).map((text, index) => (
        <p key={index} className="cv-text">
          <Rich text={text} />
        </p>
      ));
    case "skills":
      return (
        <ul className="cv-skills">
          {section.groups.map((group) => (
            <li key={group.id}>
              {group.name && (
                <strong className="cv-skill-name">
                  {group.name}
                  <span className="cv-colon">: </span>
                </strong>
              )}
              <span className="cv-skill-items">
                <Rich text={group.items} />
              </span>
            </li>
          ))}
        </ul>
      );
    case "list":
      return <Bullets items={section.items} />;
    case "entries":
      return section.entries.map((entry) => <EntryBlock key={entry.id} entry={entry} lang={lang} />);
  }
}

function EntryBlock({ entry, lang }: { entry: Entry; lang: Lang }) {
  return (
    <div className="cv-entry">
      <EntryHead entry={entry} location={entry.location} level={3} />
      <EntryBody entry={entry} lang={lang} />
      {entry.children.map((child) => (
        <div className="cv-child" key={child.id}>
          <EntryHead entry={child} location="" level={4} />
          <EntryBody entry={child} lang={lang} />
        </div>
      ))}
    </div>
  );
}

function EntryHead({ entry, location, level }: { entry: SubEntry; location: string; level: 3 | 4 }) {
  const Heading = level === 3 ? "h3" : "h4";
  if (!entry.title && !entry.subtitle && !entry.period) return null;
  return (
    <div className="cv-entry-head">
      <Heading className="cv-entry-title">
        {entry.title}
        {entry.subtitle && (
          <span className="cv-entry-sub">
            {entry.title && <span className="cv-sep"> | </span>}
            {entry.subtitle}
          </span>
        )}
        {location && <span className="cv-entry-place">, {location}</span>}
        {entry.link && (
          <span className="cv-entry-site">
            {(entry.title || entry.subtitle) && <span className="cv-sep"> | </span>}
            <a className="cv-entry-link" href={entry.link}>
              {prettyUrl(entry.link)}
            </a>
          </span>
        )}
      </Heading>
      {entry.period && <span className="cv-period">{entry.period}</span>}
    </div>
  );
}

function EntryBody({ entry, lang }: { entry: SubEntry; lang: Lang }) {
  return (
    <>
      {paragraphs(entry.summary).map((text, index) => (
        <p key={index} className="cv-text">
          <Rich text={text} />
        </p>
      ))}
      <Bullets items={entry.bullets} />
      {entry.tech && (
        <p className="cv-tech">
          <span className="cv-tech-label">{LABELS[lang].tech}: </span>
          {entry.tech}
        </p>
      )}
    </>
  );
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="cv-bullets">
      {items.map((item, index) => (
        <li key={index}>
          <Rich text={item} />
        </li>
      ))}
    </ul>
  );
}
