import { SectionLabel } from "@/components/atoms/SectionLabel";
import { FAQItem } from "@/components/molecules/FAQItem";
import { FAQ_ITEMS as faqs } from "@/lib/constants/faq";

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
};

export function FAQSection() {
  return (
    <section className="w-full px-4 py-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <div className="mx-auto max-w-3xl space-y-12">
        <div className="text-center space-y-3">
          <SectionLabel>Questions fréquentes</SectionLabel>
          <h2 className="font-display bg-gradient-to-r from-[var(--brand-red)] to-[var(--accent-orange-text)] bg-clip-text text-3xl font-bold tracking-tight text-transparent">
            Tout savoir sur le TEF/TCF Canada
          </h2>
          <p className="mx-auto max-w-xl text-base text-[var(--slate-400)]">
            Les réponses aux questions les plus courantes sur l&apos;examen et notre méthode de
            préparation.
          </p>
        </div>

        <div className="space-y-4">
          {faqs.map((faq) => (
            <FAQItem key={faq.question} question={faq.question} answer={faq.answer} />
          ))}
        </div>
      </div>
    </section>
  );
}
