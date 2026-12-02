import type { Metadata } from "next";
import type { ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Mail as MailIcon,
  ShoppingBag,
  Store,
} from "lucide-react";

import { GRID, PageBanner } from "@/components/page-banner";
import { BODY, Mail } from "@/components/page-prose";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StructuredData } from "@/components/structured-data";
import { OG_FALLBACK_IMAGE, SITE_NAME, SITE_URL, absolute } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";

const TITLE = "Контакт";
const PATH = "/kontakt";
const DESCRIPTION =
  `Пишете ни за неточна цена, погрешна големина или неактивен линк на ` +
  `${SITE_NAME}, или за деловна соработка. Одговараме во рок од 24 до ` +
  "48 часа.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: absolute(PATH),
    type: "website",
    images: [{ url: absolute(OG_FALLBACK_IMAGE) }],
  },
  twitter: {
    title: TITLE,
    description: DESCRIPTION,
    images: [absolute(OG_FALLBACK_IMAGE)],
  },
};

/**
 * The contact page.
 *
 * Two audiences arrive here with opposite intentions -- a shopper who
 * found a price that is wrong, and a shop that wants to be listed -- and
 * the one useful thing this page can do is let each of them see, in one
 * glance, which half is theirs. Hence two cards rather than one list:
 * the shopper reading „Пријавите неточна цена" does not have to read past
 * four sentences about advertising to find it.
 *
 * The address is the same for both, and is not hidden behind a form. A
 * form would mean a mailbox we have to poll, a spam surface, and a
 * sender who cannot see what they sent; a `mailto:` leaves the message in
 * the sender's own Sent folder, which is where someone reporting a wrong
 * price will look for it.
 */
export default function ContactPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <StructuredData
        nodes={[
          breadcrumbLd([
            { name: "Почетна", path: "/" },
            { name: TITLE, path: PATH },
          ]),
          {
            "@type": "ContactPage",
            "@id": `${absolute(PATH)}#contact`,
            url: absolute(PATH),
            name: TITLE,
            description: DESCRIPTION,
            inLanguage: "mk",
            isPartOf: { "@id": `${SITE_URL}/#website` },
            mainEntity: {
              "@type": "Organization",
              "@id": `${SITE_URL}/#organization`,
              name: SITE_NAME,
              // Two points, because the two cards are genuinely two
              // queues even though they share an inbox today.
              contactPoint: [
                {
                  "@type": "ContactPoint",
                  contactType: "customer support",
                  email: "kontakt@topcena.mk",
                  availableLanguage: ["mk"],
                },
                {
                  "@type": "ContactPoint",
                  contactType: "sales",
                  email: "kontakt@topcena.mk",
                  availableLanguage: ["mk"],
                },
              ],
            },
          },
        ]}
      />
      <SiteHeader />

      <main className="flex-1">
        <PageBanner title={TITLE} />

        <div className={`${GRID} py-10 sm:py-14`}>
          {/* The intro keeps the reading measure. The cards below do not
              and should not: a card is scanned, not read in long lines,
              and two of them at half the grid each are already narrower
              than the prose. */}
          <section className="max-w-[65ch]">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Контактирајте нè
            </h2>
            <div className={`mt-3 space-y-4 ${BODY}`}>
              <p>
                Имате прашање, забелешка или предлог за подобрување на
                TopCena.mk? Слободно пишете ни. Секое мислење ни е важно и ни
                помага да ја направиме платформата подобра.
              </p>
              <p>
                Ќе се потрудиме да ви одговориме во најкраток можен рок, обично
                во рок од 24 до 48 часа.
              </p>
            </div>
          </section>

          {/* The two facts someone came here for, lifted out of the
              paragraph that also contains them. Said twice on purpose:
              the paragraph is the promise and this is the answer. */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border bg-muted/40 px-3.5 py-2 text-sm font-medium text-foreground">
              <Clock className="size-4 text-muted-foreground" aria-hidden />
              Одговор во рок од 24 до 48 часа
            </span>
            <a
              href="mailto:kontakt@topcena.mk"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
            >
              <MailIcon className="size-4" aria-hidden />
              kontakt@topcena.mk
            </a>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
            <Card
              icon={<ShoppingBag className="size-5" aria-hidden />}
              title="За корисници и купувачи"
              lead="Обратете ни се доколку сакате да:"
              footerLabel="Е-пошта"
              points={[
                "Пријавите неточна цена или погрешни информации за производ.",
                "Пријавите погрешно прикажана големина или неактивен линк.",
                "Предложите нова онлајн продавница што би сакале да ја видите на TopCena.mk.",
                "Ни испратите прашање, забелешка или предлог за подобрување.",
              ]}
            />
            <Card
              icon={<Store className="size-5" aria-hidden />}
              title="За онлајн продавници и огласувачи"
              lead="Доколку сте сопственик или претставник на онлајн продавница и сакате да соработувате со нас, контактирајте нè за:"
              footerLabel="Деловна соработка"
              points={[
                "Вклучување на вашиот каталог на производи на TopCena.mk.",
                "Промоција на вашите производи и понуди.",
                "Поставување рекламни банери.",
                "Информации за условите и можностите за деловна соработка.",
              ]}
            />
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

/**
 * One audience's card.
 *
 * `h-full` on the inner column with the address pushed down by `mt-auto`,
 * so the two cards' footers line up however many lines the leads take.
 * Without it the shorter card's address floats halfway up the taller
 * one's bullets, which reads as a layout accident.
 */
function Card({
  icon,
  title,
  lead,
  points,
  footerLabel,
}: {
  icon: ReactNode;
  title: string;
  lead: string;
  points: string[];
  footerLabel: string;
}) {
  return (
    <section className="flex flex-col rounded-xl border bg-card p-6 shadow-sm transition-shadow hover:shadow-md sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          {icon}
        </span>
        <h2 className="pt-1.5 text-lg font-bold tracking-tight text-foreground sm:text-xl">
          {title}
        </h2>
      </div>

      <p className="mt-4 text-base leading-[1.7] text-foreground">{lead}</p>

      <ul className="mt-4 space-y-3">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-[5px] size-[18px] shrink-0 text-price"
              aria-hidden
            />
            <span className="text-base leading-[1.7] text-foreground">
              {point}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 border-t pt-5 text-base">
        <span className="font-semibold text-foreground">{footerLabel}:</span>
        <Mail />
        <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
      </p>
    </section>
  );
}
