import type { Metadata } from "next";

export const SITE_URL = "https://resumehelp.in";
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;

interface PageSeoOptions {
  title: string;
  description: string;
  path:
    | "/"
    | "/free-resume-check"
    | "/order"
    | "/privacy"
    | "/refund-policy"
    | "/terms"
    | "/contact"
    | "/about";
}

export function buildPageMetadata({
  title,
  description,
  path,
}: PageSeoOptions): Metadata {
  const canonicalUrl = path === "/" ? SITE_URL : `${SITE_URL}${path}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "ResumeHelp",
      locale: "en_IN",
      type: "website",
      images: [
        {
          url: `${SITE_URL}/opengraph-image`,
          width: 1200,
          height: 630,
          alt: "ResumeHelp — ATS-friendly resume writing and free resume checker",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`${SITE_URL}/opengraph-image`],
    },
  };
}

function buildBreadcrumbList(items: Array<{ name: string; path: string }>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.path === "/" ? SITE_URL : `${SITE_URL}${item.path}`,
    })),
  };
}

const OG_IMAGE_URL = `${SITE_URL}/opengraph-image`;

const ORGANIZATION_ENTITY = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: "ResumeHelp",
  url: SITE_URL,
  description:
    "Student-run online resume writing service and free ATS resume checker for college students and freshers in India.",
  logo: {
    "@type": "ImageObject",
    url: `${SITE_URL}/android-chrome-512x512.png`,
    width: 512,
    height: 512,
  },
  email: "ResumeHelpOfficial@proton.me",
  address: {
    "@type": "PostalAddress",
    addressLocality: "Patna",
    addressRegion: "Bihar",
    addressCountry: "IN",
  },
  areaServed: {
    "@type": "Country",
    name: "India",
  },
  contactPoint: {
    "@type": "ContactPoint",
    email: "ResumeHelpOfficial@proton.me",
    contactType: "customer support",
    areaServed: "IN",
    availableLanguage: ["en-IN", "en"],
  },
};

export function getHomeJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      ORGANIZATION_ENTITY,
      {
        "@type": "WebSite",
        "@id": WEBSITE_ID,
        url: SITE_URL,
        name: "ResumeHelp",
        description:
          "ATS-friendly resume writing and free AI resume readiness checker for Indian college students and freshers.",
        inLanguage: "en-IN",
        publisher: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/#webpage`,
        url: SITE_URL,
        name: "ResumeHelp | Resume Writing for Freshers in India",
        description:
          "Get an ATS-friendly resume for your first job or internship. Check your resume ATS score free or order fresher resume writing in India from ₹249.",
        inLanguage: "en-IN",
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: OG_IMAGE_URL,
        },
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORGANIZATION_ID },
      },
      {
        "@type": "Service",
        name: "Resume Writing for College Students & Freshers",
        serviceType: "Resume Writing & ATS Resume Checking",
        provider: { "@id": ORGANIZATION_ID },
        areaServed: {
          "@type": "Country",
          name: "India",
        },
        hasOfferCatalog: {
          "@type": "OfferCatalog",
          name: "ResumeHelp Plans",
          itemListElement: [
            {
              "@type": "Offer",
              name: "Free Resume Check",
              price: "0",
              priceCurrency: "INR",
              availability: "https://schema.org/InStock",
              url: `${SITE_URL}/free-resume-check`,
            },
            {
              "@type": "Offer",
              name: "Student Standard",
              price: "249",
              priceCurrency: "INR",
              availability: "https://schema.org/InStock",
              url: `${SITE_URL}/order?plan=standard`,
            },
            {
              "@type": "Offer",
              name: "Student Premium",
              price: "699",
              priceCurrency: "INR",
              availability: "https://schema.org/InStock",
              url: `${SITE_URL}/order?plan=premium`,
            },
          ],
        },
      },
    ],
  };
}

export function getFreeCheckJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/free-resume-check#webpage`,
        url: `${SITE_URL}/free-resume-check`,
        name: "Free ATS Resume Checker & Score for Freshers | ResumeHelp",
        description:
          "Check your resume ATS score for free. Upload a PDF or DOCX resume for a 5-category readiness report and practical improvement suggestions for students.",
        inLanguage: "en-IN",
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: OG_IMAGE_URL,
        },
        isPartOf: { "@id": WEBSITE_ID },
      },
      buildBreadcrumbList([
        { name: "Home", path: "/" },
        { name: "Free Resume Check", path: "/free-resume-check" },
      ]),
      {
        "@type": "WebApplication",
        name: "ResumeHelp Free ATS Resume Checker",
        url: `${SITE_URL}/free-resume-check`,
        applicationCategory: "BusinessApplication",
        operatingSystem: "Any",
        browserRequirements: "Requires JavaScript and a modern web browser",
        inLanguage: "en-IN",
        isAccessibleForFree: true,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "INR",
        },
        provider: { "@id": ORGANIZATION_ID },
      },
    ],
  };
}

export function getOrderJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${SITE_URL}/order#webpage`,
        url: `${SITE_URL}/order`,
        name: "Order ATS-Friendly Fresher Resume (From ₹249) | ResumeHelp",
        description:
          "Order a personally reviewed, ATS-friendly student or fresher resume. Choose Student Standard (₹249) or Student Premium (₹699) with PDF and Word delivery.",
        inLanguage: "en-IN",
        primaryImageOfPage: {
          "@type": "ImageObject",
          url: OG_IMAGE_URL,
        },
        isPartOf: { "@id": WEBSITE_ID },
      },
      buildBreadcrumbList([
        { name: "Home", path: "/" },
        { name: "Order Resume", path: "/order" },
      ]),
      {
        "@type": "Service",
        name: "Student & Fresher Resume Writing",
        serviceType: "Resume Writing Service",
        provider: { "@id": ORGANIZATION_ID },
        areaServed: {
          "@type": "Country",
          name: "India",
        },
        offers: [
          {
            "@type": "Offer",
            name: "Student Standard",
            price: "249",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: `${SITE_URL}/order?plan=standard`,
          },
          {
            "@type": "Offer",
            name: "Student Premium",
            price: "699",
            priceCurrency: "INR",
            availability: "https://schema.org/InStock",
            url: `${SITE_URL}/order?plan=premium`,
          },
        ],
      },
    ],
  };
}

export function getLegalPageJsonLd(
  title: string,
  path: "/privacy" | "/refund-policy" | "/terms" | "/contact" | "/about",
  breadcrumbLabel: string,
  options?: {
    description?: string;
    dateModified?: string;
  }
) {
  const pageType =
    path === "/about"
      ? "AboutPage"
      : path === "/contact"
      ? "ContactPage"
      : "WebPage";

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": pageType,
        "@id": `${SITE_URL}${path}#webpage`,
        url: `${SITE_URL}${path}`,
        name: title,
        ...(options?.description ? { description: options.description } : {}),
        ...(options?.dateModified ? { dateModified: options.dateModified } : {}),
        inLanguage: "en-IN",
        isPartOf: { "@id": WEBSITE_ID },
        about: { "@id": ORGANIZATION_ID },
      },
      buildBreadcrumbList([
        { name: "Home", path: "/" },
        { name: breadcrumbLabel, path },
      ]),
    ],
  };
}
