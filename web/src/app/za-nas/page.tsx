import type { Metadata } from "next";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpDown,
  BadgeCheck,
  CheckCircle2,
  ExternalLink,
  Layers,
  RefreshCw,
} from "lucide-react";

import { GRID, PageBanner } from "@/components/page-banner";
import { BODY, MEASURE, Mail } from "@/components/page-prose";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { StructuredData } from "@/components/structured-data";
import { SITE_NAME, SITE_URL, absolute } from "@/lib/site";
import { breadcrumbLd } from "@/lib/structured-data";

const TITLE = "За нас";
const PATH = "/za-nas";
const DESCRIPTION =
  `${SITE_NAME} е македонска платформа за споредба на цени на обувки, ` +
  "облека, спортска опрема и парфеми — сите понуди на едно место, " +
  "подредени од најниската цена.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: absolute(PATH),
    type: "website",
    images: [{ url: absolute("/images/pages/about-team.jpg") }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [absolute("/images/pages/about-team.jpg")],
  },
};

/**
 * The five things the site does, as the page says them.
 *
 * Kept as data so the grid is a `map` rather than five near-identical
 * blocks: five copies of the same markup is five places for one to lose
 * its icon tint or gain a different heading size.
 */
const HOW: ReadonlyArray<{
  icon: ReactNode;
  title: string;
  body: string;
}> = [
  {
    icon: <Layers className="size-5" aria-hidden />,
    title: "Сите понуди на едно место",
    body:
      "Наместо да пребарувате низ десетици онлајн продавници, на TopCena.mk " +
      "можете да ги споредите понудите за истиот производ и да видите каде " +
      "се нуди по најповолна цена.",
  },
  {
    icon: <BadgeCheck className="size-5" aria-hidden />,
    title: "Бесплатно користење",
    body:
      "Пребарувањето и споредбата на цените се целосно бесплатни. Не е " +
      "потребна регистрација.",
  },
  {
    icon: <ExternalLink className="size-5" aria-hidden />,
    title: "Купувате директно од продавницата",
    body:
      "TopCena.mk не продава производи. Кога ќе ја изберете понудата што ви " +
      "одговара, ве упатуваме директно на веб-страницата на продавницата, " +
      "каде што можете да ги погледнете деталите и да ја направите нарачката.",
  },
  {
    icon: <ArrowUpDown className="size-5" aria-hidden />,
    title: "Транспарентно рангирање на понудите",
    // „вкупната цена, вклучувајќи ја и доставата" in the copy as supplied.
    // The site does not rank on delivery and deliberately does not hold it:
    // the shops publish it inconsistently, so quoting a total built on it
    // was dropped from the offer row along with the estimate beside it.
    // A claim about the ranking is the last place to leave a behaviour
    // that is not there -- the rest of this item is the strongest thing on
    // the page, and it only works if the first sentence is true.
    body:
      "Понудите ги подредуваме според цената. Најповолната понуда е секогаш " +
      "на прво место. Ниту една продавница не може да плати за да добие " +
      "подобра позиција или да ги потисне поевтините понуди.",
  },
  {
    icon: <RefreshCw className="size-5" aria-hidden />,
    title: "Ажурирање на податоците",
    body:
      "Информациите за производите, цените и достапноста ги преземаме " +
      "автоматски од јавно достапните каталози на онлајн продавниците. " +
      "Податоците редовно се освежуваат, а времето на последната проверка е " +
      "прикажано кај секоја понуда.",
  },
];

const PARTNERSHIP: ReadonlyArray<{ title: string; body: string }> = [
  {
    title: "Вклучување на производи",
    body: "Прикажување на вашиот каталог на производи и понуди на TopCena.mk.",
  },
  {
    title: "Плаќање по клик (CPC)",
    body:
      "Продавниците плаќаат само за кликовите што ги упатуваат " +
      "заинтересираните купувачи кон нивната веб-страница, преку систем на " +
      "припејд кредит.",
  },
  {
    title: "Заштита од повторно наплатени кликови",
    body:
      "Истиот посетител може да генерира најмногу еден наплатен клик за иста " +
      "понуда во период од 60 минути.",
  },
  {
    title: "Рекламно огласување",
    body: "Можност за промоција преку рекламни банери на платформата.",
  },
];

/**
 * The about page.
 *
 * Three sections with a different shape each, because they are doing
 * three different jobs: the story is prose and keeps the reading measure;
 * the five things the site does are scanned, not read, so they are a grid
 * at full width; and the partnership pitch is addressed to a different
 * reader, which the reversed split marks without a heading having to say
 * so.
 *
 * The two photographs are the only ones on the site outside the product
 * grid. They are here rather than on the policy pages for a reason: this
 * is the page where a shopper decides whether there are people behind the
 * prices, and that is not a question type can answer.
 */
export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <StructuredData
        nodes={[
          breadcrumbLd([
            { name: "Почетна", path: "/" },
            { name: TITLE, path: PATH },
          ]),
          {
            "@type": "AboutPage",
            "@id": `${absolute(PATH)}#about`,
            url: absolute(PATH),
            name: TITLE,
            description: DESCRIPTION,
            inLanguage: "mk",
            isPartOf: { "@id": `${SITE_URL}/#website` },
            // The page is about the organisation, so it points at the node
            // the home page already defines rather than describing a second
            // one that would compete with it.
            mainEntity: { "@id": `${SITE_URL}/#organization` },
            primaryImageOfPage: {
              "@type": "ImageObject",
              url: absolute("/images/pages/about-team.jpg"),
            },
          },
        ]}
      />
      <SiteHeader />

      <main className="flex-1">
        <PageBanner title={TITLE} />

        {/* ------------------------------------------- 1. the story */}
        <section className={`${GRID} py-10 sm:py-14`}>
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[55fr_45fr] lg:gap-12">
            <div>
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                За TopCena.mk
              </h2>
              {/* The measure applies here and nowhere else on this page:
                  this is the only part of it anyone reads a line at a
                  time. The column is already near it, so the cap is a
                  guard rather than a change. */}
              <div className={`mt-4 space-y-4 ${MEASURE} ${BODY}`}>
                <p>
                  TopCena.mk настана од една едноставна, секојдневна потреба –
                  да можете полесно да ја пронајдете најдобрата цена за
                  производот што сакате да го купите. Истиот пар патики, јакна
                  или парфем често се нуди во повеќе онлајн продавници, но по
                  различни цени. Понекогаш разликата изнесува неколку стотини,
                  па дури и неколку илјади денари.
                </p>
                <p>
                  Токму затоа ја создадовме TopCena.mk – македонска платформа
                  за пребарување и споредба на цени на обувки, облека, детска
                  облека и опрема, спортска опрема, парфеми и други производи
                  од онлајн продавниците во Македонија.
                </p>
                <p>
                  Наместо да пребарувате низ десетици веб-страници и рачно да
                  ги проверувате цените и достапноста, TopCena.mk ги собира
                  понудите за исти производи на едно место. Така можете брзо и
                  лесно да ги споредите цените, да проверите каде има достапна
                  големина и да ја изберете понудата што најмногу ви одговара.
                </p>
                <p>
                  Нашата цел е онлајн купувањето да го направиме
                  потранспарентно, поедноставно и поисплатливо. Веруваме дека
                  секој купувач заслужува да има пристап до јасни информации и
                  можност да донесе информирана одлука, а секоја продавница што
                  нуди добра цена и квалитетна услуга заслужува да биде полесно
                  пронајдена.
                </p>
                <p>
                  За прашања, предлози или информации за вклучување на вашата
                  онлајн продавница во TopCena.mk, можете да нè контактирате
                  преку нашата{" "}
                  <Link
                    href="/kontakt"
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    страница за контакт
                  </Link>
                  .
                </p>
              </div>
            </div>

            <Photo
              src="/images/pages/about-team.webp"
              alt="Тим во работен состанок околу маса"
              // `object-left`: the table and the people are on the left of
              // the frame and the branded glass on the right, which a
              // centred 4:3 crop puts squarely in the middle.
              position="object-left"
              priority
            />
          </div>
        </section>

        {/* ------------------------------- 2. what the site does */}
        {/* A tinted band, edge to edge, so the five scannable things read
            as one block rather than as more of the story above. */}
        <section className="border-y bg-muted/30 py-10 sm:py-14">
          <div className={GRID}>
            <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Како функционира TopCena.mk?
            </h2>
            <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
              {HOW.map((item) => (
                <li key={item.title} className="flex flex-col">
                  <span className="grid size-11 place-items-center rounded-full bg-primary/10 text-primary">
                    {item.icon}
                  </span>
                  <h3 className="mt-4 text-base font-bold leading-snug text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-[15px] leading-[1.7] text-foreground/90">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ------------------------- 3. the pitch to the other side */}
        <section className={`${GRID} py-10 sm:py-14`}>
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[45fr_55fr] lg:gap-12">
            {/* Image first on a wide screen and second on a phone: the
                reversal is what marks this section as addressed to
                someone else, and on one column the heading has to come
                first or the reader meets a photograph with no idea what
                it is for. */}
            <div className="order-2 lg:order-1">
              <Photo
                src="/images/pages/about-partners.webp"
                alt="Купувач со кошничка пред полица во продавница"
                eager
              />
            </div>

            <div className="order-1 lg:order-2">
              <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                Соработка со продавници и огласувачи
              </h2>
              <div className={`mt-4 space-y-4 ${BODY}`}>
                <p>
                  TopCena.mk им овозможува на онлајн продавниците да ги
                  претстават своите производи пред купувачи кои активно бараат
                  и споредуваат цени.
                </p>
                <p>Соработката вклучува:</p>
              </div>

              <ul className="mt-4 space-y-3.5">
                {PARTNERSHIP.map((item) => (
                  <li key={item.title} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-[6px] size-[18px] shrink-0 text-price"
                      aria-hidden
                    />
                    <p className="text-base leading-[1.7] text-foreground">
                      <span className="font-semibold">{item.title}:</span>{" "}
                      {item.body}
                    </p>
                  </li>
                ))}
              </ul>

              <p className={`mt-6 ${BODY}`}>
                Заинтересирани сте за соработка? Контактирајте нè на <Mail /> за
                повеќе информации и понуди.
              </p>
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
 * A fixed 4:3 box with the image cropped into it, rather than letting the
 * file's own proportions set the height: the two sources are 3:2 and a
 * column whose height depends on which photograph someone dropped in is
 * a column that breaks the next time one is replaced.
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
