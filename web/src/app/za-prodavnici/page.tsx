import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  BadgePercent,
  CheckCircle2,
  FileCheck2,
  RefreshCw,
  ScaleIcon,
  Search,
} from "lucide-react";

import { GRID, PageBanner } from "@/components/page-banner";
import { BODY, Mail } from "@/components/page-prose";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StructuredData } from "@/components/structured-data";
import { SITE_NAME, SITE_URL, absolute } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";

const TITLE = "За продавници и огласувачи";
const PATH = "/za-prodavnici";
const DESCRIPTION =
  `Вклучете ја вашата продавница во ${SITE_NAME}: автоматско ажурирање ` +
  "на производите и припејд кредити по клик, без месечна претплата.";

/**
 * How wide a line of this page's prose is allowed to get.
 *
 * Wider than `page-prose`'s 65ch, and deliberately: the legal pages are
 * read a clause at a time by someone hunting for one of them, while this
 * is read front to back by someone deciding whether to get in touch. The
 * split sections are already narrower than this, so the cap only bites on
 * the two full-width blocks -- where, uncapped, a line at 1440 would run
 * to about 150 characters.
 */
const MEASURE = "max-w-[75ch]";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: absolute(PATH),
    type: "website",
    images: [{ url: absolute("/images/pages/merchants-brands.jpg") }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [absolute("/images/pages/merchants-brands.jpg")],
  },
};

/** The three reasons, as the page argues them. */
const REASONS: ReadonlyArray<{
  icon: ReactNode;
  title: string;
  body: string;
}> = [
  {
    icon: <Search className="size-[18px]" aria-hidden />,
    title: "Посетители заинтересирани за купување",
    body:
      "Корисниците пребаруваат конкретни производи, модели и големини, ги " +
      "споредуваат понудите и со еден клик можат да продолжат директно до " +
      "вашата продавница.",
  },
  {
    icon: <RefreshCw className="size-[18px]" aria-hidden />,
    title: "Автоматско ажурирање на производите",
    body:
      "Производите, цените, попустите и достапноста се ажурираат автоматски, " +
      "без потреба вашиот тим рачно да ги внесува и менува податоците.",
  },
  {
    icon: <ScaleIcon className="size-[18px]" aria-hidden />,
    title: "Фер и транспарентно рангирање",
    body:
      "Понудите се подредуваат според цената и достапноста. Платеното " +
      "огласување не влијае врз редоследот на резултатите од споредбата.",
  },
];

/**
 * The three parts of the arrangement.
 *
 * Numbered rather than bulleted because the third is a condition on the
 * second -- the click window only means anything once credits are being
 * spent -- and a bullet list would present it as a fourth benefit.
 */
const HOW_IT_WORKS: ReadonlyArray<{
  title: string;
  paragraphs: readonly string[];
}> = [
  {
    title: "Поставување и вклучување на производите од вашата продавница",
    paragraphs: [
      "При започнување на соработката се врши техничко поврзување и " +
      "вклучување на производите од вашата продавница во системот на " +
      "TopCena.mk.\nВо зависност од категориите што сакате да ги вклучите, " +
      "се договараат начинот на поврзување и условите за поставување.",
    ],
  },
  {
    title: "Припејд систем со кредити",
    paragraphs: [
      "По вклучувањето на производите од вашата продавница, можете да го надополнувате вашиот " +
        "кредитен баланс со избран пакет. Кредитите се трошат кога посетител " +
        "ќе кликне на ваша понуда и ќе биде пренасочен кон веб-страницата на " +
        "вашата продавница.",
      "Потрошувачката на кредити зависи од категоријата на производот, при " +
        "што различни категории може да имаат различна вредност на клик.",
      "Нема месечни претплати или долгорочни обврски. Вие го контролирате " +
        "буџетот и одлучувате кога и колку ќе го надополните кредитниот " +
        "баланс.",
    ],
  },
  {
    title: "Заштита од повторени кликови",
    paragraphs: [
      "За да избегнеме непотребна потрошувачка на кредити, воведуваме " +
        "заштита од повторени кликови. Ако истиот посетител кликне повеќе " +
        "пати на иста понуда во период од 60 минути, системот евидентира " +
        "само еден валиден клик и еднаш ги одзема соодветните кредити.",
    ],
  },
];

/** The three steps, in the order they happen. */
const STEPS: ReadonlyArray<{ title: string; body: ReactNode }> = [
  {
    title: "Испратете ни линк",
    body: (
      <>
        Испратете ни ја веб-адресата на вашата онлајн продавница на <Mail />.
      </>
    ),
  },
  {
    title: "Проверка и понуда",
    body:
      "Ќе ја разгледаме понудата на вашата продавница, ќе ги провериме можностите за " +
      "техничко поврзување и ќе ви испратиме индивидуална понуда со " +
      "условите и цените за соработка.",
  },
  {
    title: "Вклучување на производите",
    body:
      "По договорот и почетната уплата, ги поврзуваме вашите производи со " +
      "системот и ги правиме достапни за пребарување на TopCena.mk.",
  },
];

/**
 * The page addressed to the other side of the marketplace.
 *
 * Same bones as `/za-nas` -- banner, two alternating splits around a
 * tinted band -- because the two pages are read by people arriving from
 * the same footer and a different shape would read as a different site.
 * What differs is the ending: `/za-nas` closes on a sentence, this one
 * closes on a card, because it is the only standing page whose whole
 * purpose is to produce an email.
 */
export default function ForMerchantsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <StructuredData
        nodes={[
          breadcrumbLd([
            { name: "Почетна", path: "/" },
            { name: TITLE, path: PATH },
          ]),
          {
            "@type": "WebPage",
            "@id": `${absolute(PATH)}#page`,
            url: absolute(PATH),
            name: TITLE,
            description: DESCRIPTION,
            inLanguage: "mk",
            isPartOf: { "@id": `${SITE_URL}/#website` },
            about: { "@id": `${SITE_URL}/#organization` },
            primaryImageOfPage: {
              "@type": "ImageObject",
              url: absolute("/images/pages/merchants-brands.jpg"),
            },
          },
        ]}
      />
      <SiteHeader />

      <main className="flex-1">
        <PageBanner title={TITLE} />

        {/* ------------------------------ 1. the offer, and why */}
        <section className={`${GRID} py-10 sm:py-14`}>
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[55fr_45fr] lg:gap-12">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Претставете ги вашите производи пред купувачите на TopCena.mk
              </h2>
              <div className={`mt-4 space-y-4 ${BODY}`}>
                <p>
                  TopCena.mk ги поврзува македонските онлајн продавници со
                  купувачи кои активно бараат конкретни производи и ги
                  споредуваат понудите пред да донесат одлука за купување.
                </p>
                <p>
                  Со вклучување на вашата продавница на TopCena.mk, вашите
                  производи стануваат полесно достапни за посетители кои веќе
                  знаат што бараат. Наместо да се обидувате да допрете до
                  широка публика, ги претставувате своите понуди пред луѓе кои
                  се заинтересирани токму за производите што ги продавате.
                </p>
              </div>

              <h2 className="mt-10 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Зошто да ја вклучите вашата продавница?
              </h2>
              <ul className="mt-5 space-y-5">
                {REASONS.map((reason) => (
                  <li key={reason.title} className="flex items-start gap-3.5">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                      {reason.icon}
                    </span>
                    <div>
                      <h3 className="text-base font-bold leading-snug text-foreground">
                        {reason.title}
                      </h3>
                      <p className="mt-1.5 text-base leading-[1.7] text-foreground">
                        {reason.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <Photo
              src="/images/pages/merchants-brands.webp"
              alt="Излози на спортски брендови во трговски центар"
              priority
            />
          </div>
        </section>

        {/* ---------------------- 2. the arrangement, on a band */}
        {/* Tinted and edge to edge, the same device `/za-nas` uses: this
            is the part a shop owner is actually weighing, and it should
            read as one block rather than as more of the pitch above. */}
        <section className="border-y bg-muted/30 py-10 sm:py-14">
          <div className={GRID}>
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Како функционира соработката?
            </h2>
            <p className={`mt-4 ${MEASURE} ${BODY}`}>
              Соработката со TopCena.mk се состои од две компоненти:
              еднократно вклучување на вашите производи и припејд систем со кредити за
              посетителите што се упатуваат кон вашата продавница.
            </p>

            <ol className="mt-8 grid grid-cols-1 gap-7 md:grid-cols-3 lg:gap-8">
              {HOW_IT_WORKS.map((item, i) => (
                <li key={item.title} className="flex flex-col">
                  <span
                    className="grid size-9 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
                    aria-hidden
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-base font-bold leading-snug text-foreground">
                    {item.title}
                  </h3>
                  <div className="mt-2 space-y-3">
                    {item.paragraphs.map((p) => (
                        <p
                            key={p.slice(0, 32)}
                            className="whitespace-pre-line text-[15px] leading-[1.7] text-foreground/90"
                        >
                          {p}
                        </p>
                    ))}
                  </div>
                </li>
              ))}
            </ol>

            {/* The commercial terms, as a note rather than a last
                paragraph: it is the one sentence in this band that says
                nothing is published and everything is quoted, and as bare
                text at the foot of three columns it read as a trailing
                remark.

                `bg-background` against the band's own tint is what makes
                the box legible -- a tinted box on a tinted band is a
                rectangle nobody sees. Uncapped from `lg`, since the whole
                point is that it holds one line.

                `items-start` with `sm:items-center`: centred looks right
                beside one line of text and wrong beside three, which is
                what this becomes on a phone. */}
            <div
              className={`mt-8 ${MEASURE} flex items-start gap-3 rounded-lg border border-border/80 bg-background px-4 py-3.5 sm:items-center lg:max-w-none`}
            >
              <FileCheck2
                className="mt-0.5 size-[18px] shrink-0 text-primary sm:mt-0"
                aria-hidden
              />
              <p className="text-[15px] leading-[1.7] text-foreground">
                Цените за вклучување на вашите производи, пакетите со кредити и
                деталните услови за соработка ги доставуваме преку индивидуална
                понуда.
              </p>
            </div>
          </div>
        </section>

        {/* --------------------------------- 3. the advertising */}
        <section className={`${GRID} py-10 sm:py-14`}>
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[45fr_55fr] lg:gap-12">
            {/* Reversed, like `/za-nas`'s third section: the change of
                side is what marks this as a second, separate offer. The
                heading still comes first on one column. */}
            <div className="order-2 lg:order-1">
              <Photo
                src="/images/pages/merchants-analytics.webp"
                alt="Лаптоп со графикони за посетеност на веб-страница"
                eager
              />
            </div>

            <div className="order-1 lg:order-2">
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Рекламирајте се на TopCena.mk
              </h2>
              <div className={`mt-4 space-y-4 ${BODY}`}>
                <p>
                  Покрај споредбата на цени, TopCena.mk нуди можност за
                  рекламирање преку банер-огласи на почетната страница и други
                  позиции на платформата.
                </p>
                <p>
                  Рекламниот простор на TopCena.mk е отворен за компании, брендови и организации кои сакаат да ги промовираат своите производи и услуги. Преку рекламни банери на почетната страница и други позиции на платформата, можете да го претставите вашиот бренд пред посетителите на TopCena.mk, без разлика дали вашите производи се дел од понудата што ја прикажуваме.

                </p>
                <p className="flex items-start gap-2.5">
                  <BadgePercent
                    className="mt-[5px] size-[18px] shrink-0 text-price"
                    aria-hidden
                  />
                  <span>
                    Рекламните позиции се одвоени од резултатите во споредбата
                    на цени и немаат влијание врз рангирањето на производите.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------- 4. the three steps */}
        <section className={`${GRID} pb-10 sm:pb-14`}>
          <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Како да ја вклучите вашата продавница?
          </h2>
          <ol className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3 lg:gap-8">
            {STEPS.map((step, i) => (
              <li
                key={step.title}
                className="flex flex-col rounded-xl border bg-card p-6 shadow-sm"
              >
                <span
                  className="grid size-9 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <h3 className="mt-4 text-base font-bold leading-snug text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2 text-[15px] leading-[1.7] text-foreground/90">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* ------------------------------------------ 5. the ask */}
        {/* The one thing this page exists to produce. A card rather than
            a closing paragraph, because a paragraph at the bottom of a
            long page is read by nobody who has already decided. */}
        <section className={`${GRID} pb-14 sm:pb-20`}>
          <div className="rounded-2xl border bg-muted/30 p-7 sm:p-10">
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Контактирајте нè
            </h2>
            <div className={`mt-3 ${MEASURE} space-y-3 ${BODY}`}>
              <p>
                Имате онлајн продавница и сакате да ги претставите вашите
                производи пред нови купувачи?
              </p>
              <p>
                Пишете ни на <Mail /> и ќе ви ги испратиме сите потребни
                информации за започнување соработка.
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                href="mailto:kontakt@topcena.mk"
                className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                <CheckCircle2 className="size-4" aria-hidden />
                kontakt@topcena.mk
              </a>
              <Link
                href="/kontakt"
                className="inline-flex items-center gap-2 rounded-full border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
              >
                Страница за контакт
              </Link>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}

/**
 * One of the two photographs.
 *
 * The same fixed 4:3 box `/za-nas` uses, and for the same reason: the two
 * sources here are 3:2 and 4:3, and a column whose height follows
 * whichever file was dropped in is a column that breaks on the next
 * replacement.
 */
function Photo({
  src,
  alt,
  position = "object-center",
  priority = false,
  eager = false,
}: {
  src: string;
  alt: string;
  position?: string;
  /** Above the fold: preload it and fetch it at high priority. */
  priority?: boolean;
  /**
   * Below the fold, but fetched with the page instead of on scroll.
   *
   * Deliberately not `priority`, though not for the reason you might
   * expect: Next emits `<link rel="preload" as="image">` for this one
   * either way -- verified in the built HTML, both attributes produce
   * the same preload. What `priority` adds on top is
   * `fetchPriority="high"`, which would rank a photograph the reader has
   * not scrolled to level with the banner they are looking at.
   *
   * So `eager` buys the thing that actually mattered -- no wait on the
   * intersection observer, which is what made these paint halfway down
   * the page -- without the part that would compete with the banner.
   */
  eager?: boolean;
}) {
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-2xl shadow-sm">
      <Image
        src={src}
        alt={alt}
        fill
        priority={priority}
        loading={!priority && eager ? "eager" : undefined}
        sizes="(min-width: 1024px) 45vw, 100vw"
        className={`object-cover ${position}`}
      />
    </div>
  );
}
