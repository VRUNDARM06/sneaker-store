type Section = { heading: string; paragraphs: string[] };

export default function LegalPage({
  title,
  updated,
  sections,
}: {
  title: string;
  updated: string;
  sections: Section[];
}) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10 sm:px-8">
      <h1 className="text-4xl">{title}</h1>
      <p className="mt-3 text-gray-300">Last updated: {updated}</p>

      <div className="mt-10 space-y-10">
        {sections.map((section) => (
          <section key={section.heading}>
            <h2 className="mb-3 text-2xl">{section.heading}</h2>
            <div className="space-y-3 text-gray-300">
              {section.paragraphs.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  );
}
