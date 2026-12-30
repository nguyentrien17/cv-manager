import { Fragment } from "react";
import type { Entry, Lang, Section, SubEntry } from "../schema";
import { parseBold, plainText } from "../text";
import { LABELS, paragraphs, Rich, splitItems } from "./shared";
import { ExternalLink } from "./web-common";

type HeadingTag = "h2" | "h3" | "h4";
const BELOW = { h2: "h3", h3: "h4", h4: "h4" } as const;

export function WebSection({ section, lang }: { section: Section; lang: Lang }) {
  const title = section.title.trim();
  return (
    <section className="web-section" data-kind={section.kind}>
      {title && <h2 className="web-h2">{title}</h2>}
      <div className="web-body">
        {/* Mục không có tên thì tiêu đề bên trong lùi lên một cấp, để không nhảy từ h1 xuống h3. */}
        <SectionBody section={section} lang={lang} heading={title ? "h3" : "h2"} />
      </div>
    </section>
  );
}

function SectionBody({ section, lang, heading }: { section: Section; lang: Lang; heading: "h2" | "h3" }) {
  switch (section.kind) {
    case "text":
      return <Paragraphs text={section.text} />;
    case "list":
      return <Bullets items={section.items} />;
    case "skills":
      return (
        <ul className="web-skills">
          {section.groups.map((group) => (
            <li key={group.id}>
              {group.name.trim() && <span className="web-skill-name">{group.name}</span>}
              <Items text={group.items} />
            </li>
          ))}
        </ul>
      );
    case "entries":
      return section.entries.map((entry) => (
        <WebEntry key={entry.id} entry={entry} lang={lang} heading={heading} />
      ));
  }
}

function WebEntry({ entry, lang, heading }: { entry: Entry; lang: Lang; heading: HeadingTag }) {
  const named = Boolean(entry.title.trim() || entry.subtitle.trim());
  return (
    <div className="web-entry">
      <EntryHead entry={entry} place={entry.location} lang={lang} heading={heading} />
      <EntryBody entry={entry} lang={lang} />
      {entry.children.length > 0 && (
        <div className="web-children">
          {entry.children.map((child) => (
            <div className="web-child" key={child.id}>
              <EntryHead entry={child} place="" lang={lang} heading={named ? BELOW[heading] : heading} />
              <EntryBody entry={child} lang={lang} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function EntryHead({
  entry,
  place,
  lang,
  heading: Heading,
}: {
  entry: SubEntry;
  place: string;
  lang: Lang;
  heading: HeadingTag;
}) {
  const title = entry.title.trim() || entry.subtitle.trim();
  const subtitle = entry.title.trim() ? entry.subtitle.trim() : "";
  const period = entry.period.trim();
  const location = place.trim();
  if (!title && !period && !location && !entry.link) return null;
  return (
    <div className="web-entry-head">
      {title && <Heading className="web-entry-title">{title}</Heading>}
      {(subtitle || entry.link) && (
        <p className="web-entry-sub">
          {subtitle && <span>{subtitle}</span>}{" "}
          {entry.link && <ExternalLink className="web-entry-link" href={entry.link} lang={lang} />}
        </p>
      )}
      {(period || location) && (
        <p className="web-when">
          {period && <span className="web-period">{period}</span>}{" "}
          {location && <span className="web-place">{location}</span>}
        </p>
      )}
    </div>
  );
}

function EntryBody({ entry, lang }: { entry: SubEntry; lang: Lang }) {
  return (
    <>
      <Paragraphs text={entry.summary} />
      <Bullets items={entry.bullets} />
      {entry.tech.trim() && (
        <p className="web-tech">
          <span className="web-tech-label">{LABELS[lang].tech}:</span> <Items text={entry.tech} />
        </p>
      )}
    </>
  );
}

function Paragraphs({ text }: { text: string }) {
  return paragraphs(text).map((paragraph, index) => (
    <p key={index} className="web-text">
      <Rich text={paragraph} />
    </p>
  ));
}

function Bullets({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="web-bullets">
      {items.map((item, index) => (
        <li key={index}>
          <Rich text={item} />
        </li>
      ))}
    </ul>
  );
}

/** Tên ngắn như "Tailwind CSS" được giữ liền một dòng; cụm từ dài hơn xuống dòng như câu chữ thường. */
const UNBROKEN_LENGTH = 22;

function Items({ text }: { text: string }) {
  const items = splitBold(text);
  return (
    <span className="web-items">
      {items.map((item, index) => {
        const short = plainText(item).length <= UNBROKEN_LENGTH;
        const comma = index < items.length - 1 && ",";
        return (
          <Fragment key={index}>
            {index > 0 && " "}
            {short ? (
              // Dấu phẩy nằm trong khối để không bị đẩy một mình xuống đầu dòng sau.
              <span className="web-item">
                <Rich text={item} />
                {comma}
              </span>
            ) : (
              <>
                <Rich text={item} />
                {comma}
              </>
            )}
          </Fragment>
        );
      })}
    </span>
  );
}

/** Như `splitItems`, nhưng "**React, Vue**, Git" vẫn in đậm cả React lẫn Vue. */
function splitBold(text: string): string[] {
  const parts = parseBold(text);
  const plain = parts.map((part) => part.text).join("");
  let from = 0;
  return splitItems(plain).map((item) => {
    const start = plain.indexOf(item, from);
    const end = start + item.length;
    from = end;
    let offset = 0;
    return parts
      .map((part) => {
        const piece = part.text.slice(Math.max(0, start - offset), Math.max(0, end - offset));
        offset += part.text.length;
        return part.bold && piece ? `**${piece}**` : piece;
      })
      .join("");
  });
}
