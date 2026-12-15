import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { z } from "zod";
import { RESEARCH_API_TERMS_VERSION } from "@/lib/api/research-availability";
import { getSiteUrl } from "@/lib/site-url";

export const Route = createFileRoute("/research-api-terms")({
  validateSearch: z.object({ minimal: z.coerce.string().optional() }),
  head: () => ({
    meta: [
      { title: "Terms of Research API · SameThing." },
      {
        name: "description",
        content:
          "The rules everyone who applies for or uses the SameThing. Research API must accept.",
      },
      { property: "og:title", content: "Terms of Research API · SameThing." },
      {
        property: "og:description",
        content: "The rules for using the SameThing. Research API.",
      },
    ],
    links: [{ rel: "canonical", href: getSiteUrl("/research-api-terms") }],
  }),
  component: ResearchApiTermsPage,
});

function ResearchApiTermsPage() {
  const { minimal } = Route.useSearch();
  const content = (
    <>
      {!minimal && (
        <Link
          to="/"
          className="mb-3 inline-flex items-center gap-1 text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> back
        </Link>
      )}
      <h1 className="brand-mark text-4xl text-foreground">
        Terms of Research API<span className="dot">.</span>
      </h1>
      <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
        Version {RESEARCH_API_TERMS_VERSION} · Last updated: December 2026
      </p>

      <article className="mt-6 space-y-6 text-sm leading-relaxed text-foreground">
        <Notice>
          These Terms of Research API apply to everyone who applies for, receives or uses Research
          API access. You must accept them when you apply. They are in addition to the{" "}
          <Link to="/terms" search={{ minimal: "true" }} className="underline">
            Terms of Service
          </Link>{" "}
          and the{" "}
          <Link to="/privacy" search={{ minimal: "true" }} className="underline">
            Privacy Policy
          </Link>
          ; if they conflict on the Research API, these Terms apply to it.
        </Notice>

        <Section title="1. What the Research API is">
          <p className="text-muted-foreground">
            The Research API is a small, read-only interface for approved researchers and teams. It
            returns metadata and anonymous, privacy-safe aggregates about SameThing. It is not a way
            to reach individual people or their private content. Things and Quotes data cannot be
            retrieved through the API for now; only the routes listed in the Research API
            documentation are served, and the list can change.
          </p>
        </Section>

        <Section title="2. Applying and approval">
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              You can apply without an account by leaving an email address or phone number. A key is
              delivered only in the API Dashboard of a SameThing. account, which you are responsible
              for.
            </li>
            <li>
              Give true and complete information about who you are and what you will study. If you
              apply for an organisation, you confirm you may accept these Terms for it.
            </li>
            <li>
              Access is reviewed by hand. We may approve, put you on a waiting list, narrow the
              scope or decline, and we do not have to explain a decision. A declined or waitlisted
              applicant may need to wait before applying again.
            </li>
            <li>Access may be given only for the scopes and plan we approve.</li>
          </ul>
        </Section>

        <Section title="3. Your key">
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              Your API key is personal to your workspace. Keep it secret: do not publish it, put it
              in public code or client-side apps, or share or sell it.
            </li>
            <li>
              You are responsible for all requests made with your key. If it leaks, tell us at once
              so it can be revoked.
            </li>
            <li>
              A key works only while its application stays approved and it has not been revoked or
              expired.
            </li>
          </ul>
        </Section>

        <Section title="4. Permitted use">
          <p className="text-muted-foreground">
            You may use the data for research, statistics, analysis and public-interest work that
            you described in your application, and for products and publications that rely only on
            anonymous, aggregate results. When you publish findings, describe SameThing. as the
            source accurately and do not suggest that SameThing. endorses your work.
          </p>
        </Section>

        <Section title="5. What you must not do">
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            <li>
              Try to identify, locate, profile, contact or single out any person, or combine the
              data with other data to do so. Do not try to reverse or re-identify anonymous, grouped
              or withheld figures.
            </li>
            <li>
              Use the data for advertising, targeting, scoring, credit, insurance, employment,
              housing, law enforcement, surveillance or any decision about an individual.
            </li>
            <li>
              Train, fine-tune or evaluate a machine-learning or AI model on the data, or build a
              dataset from it, unless we have agreed to it in writing.
            </li>
            <li>
              Resell, sublicense, redistribute or publish raw API responses, or offer a competing
              service built on them.
            </li>
            <li>
              Go around limits or controls: share one key between several workspaces or people, open
              several accounts to get more allowance, rotate keys to avoid limits, or probe for
              routes, fields or data that are not documented.
            </li>
            <li>
              Disrupt or overload the service, attempt unauthorised access, or test its security
              without our written permission.
            </li>
            <li>Use the API for anything unlawful or in breach of the Terms of Service.</li>
          </ul>
        </Section>

        <Section title="6. Privacy and data protection">
          <p className="text-muted-foreground">
            The API is designed not to return personal data. If you ever receive something that
            looks personal, identifying or private, stop using it, do not copy or share it, delete
            it and tell us. Small groups may be withheld from results; that is deliberate and you
            must not work around it. You must follow the data-protection and research-ethics rules
            that apply to you, including any approval your institution requires.
          </p>
          <p className="text-muted-foreground">
            We keep your application, your key details, your API Credit records and a log of your
            requests (route, time, status and size, not the content of results) to run and protect
            the service. See the Privacy Policy for retention.
          </p>
        </Section>

        <Section title="7. Limits and API Credits">
          <p className="text-muted-foreground">
            Each plan has a per-minute and a per-day request limit and a monthly allowance of API
            Credits. A request that succeeds uses API Credits as published in the documentation;
            when your Credits run out the API stops returning data until the next allowance. API
            Credits have no cash value, cannot be sold or transferred, are separate from Same
            Credits and Premium, and can be corrected where they were granted or used in error.
          </p>
          <p className="text-muted-foreground">
            The first period is free: nothing can be bought and no payment is taken. If paid options
            are introduced, the price and conditions will be shown before you confirm, and free
            access can be changed or ended with reasonable notice.
          </p>
        </Section>

        <Section title="8. Availability and changes">
          <p className="text-muted-foreground">
            The API is provided “as is” and “as available”. We may change, limit, pause or remove
            routes, fields, limits, plans or datasets at any time, including turning off a dataset
            such as Things or Quotes, and the service may be interrupted for maintenance or other
            reasons. We make no promise of uptime, accuracy, completeness or fitness for a
            particular purpose, and do not promise that any dataset will return.
          </p>
        </Section>

        <Section title="9. Suspension and ending access">
          <p className="text-muted-foreground">
            We may revoke a key, suspend or end access and refuse later applications immediately and
            without notice if we believe these Terms or the Terms of Service were broken, if the key
            or its use is a risk to people or to the service, or if the use case is no longer the
            one we approved. You can stop at any time by no longer using the key and may ask us to
            close your access. When access ends you must stop using the API and delete any raw API
            responses you stored, except results you are required by law to keep.
          </p>
        </Section>

        <Section title="10. Responsibility">
          <p className="text-muted-foreground">
            You are responsible for how you use the data and for what you publish or build with it.
            To the extent the law allows, SameThing. is not liable for indirect or consequential
            loss, lost profit or lost data arising from the API or its absence, and you will cover
            any loss we suffer because you broke these Terms. Nothing here limits a right or remedy
            that cannot lawfully be limited.
          </p>
        </Section>

        <Section title="11. Changes to these Terms">
          <p className="text-muted-foreground">
            We may update these Terms. The version number and date above show the current text. For
            material changes we will give reasonable notice in the app or by email, and we may ask
            you to accept the new version before you keep using the API. Continued use after the
            effective date means you accept the update.
          </p>
        </Section>

        <Section title="12. Contact">
          <p className="text-muted-foreground">
            Questions about the Research API or these Terms: samething@bot.cue.im. Privacy requests:
            privacy@samething.app. Please never email a key, password or card number.
          </p>
        </Section>
      </article>

      {!minimal && (
        <p className="mt-10 text-center text-[11px] uppercase tracking-widest text-muted-foreground">
          <Link to="/research-api" className="hover:text-foreground">
            Apply
          </Link>
          <span className="mx-2">·</span>
          <Link to="/terms" search={{ minimal: "true" }} className="hover:text-foreground">
            Terms
          </Link>
          <span className="mx-2">·</span>
          <Link to="/privacy" search={{ minimal: "true" }} className="hover:text-foreground">
            Privacy
          </Link>
          <span className="mx-2">·</span>
          <Link to="/faq" search={{ minimal: "true" }} className="hover:text-foreground">
            FAQ
          </Link>
        </p>
      )}
    </>
  );
  return <LegalLayout>{content}</LegalLayout>;
}

function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <main className="mx-auto max-w-2xl">{children}</main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-serif text-xl text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border border-accent/30 bg-accent/5 p-4 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
