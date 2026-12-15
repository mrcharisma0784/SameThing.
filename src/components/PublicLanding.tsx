import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ArrowRight,
  BookOpen,
  ChevronRight,
  CircleHelp,
  Eye,
  FileCode2,
  FileText,
  ScrollText,
  LockKeyhole,
  Menu,
  MessageCircle,
  Orbit,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Brand } from "@/components/Brand";

function LandingBrand({ size = "sm" }: { size?: "sm" | "md" }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full border border-border/90 bg-[#f1f1ef] p-0">
        <img src="/pp-logo.png" alt="SameThing. mark" className="h-full w-full object-contain" />
      </span>
      <Brand
        size={size}
        showMark={false}
        className={size === "sm" ? "text-[1.12rem]" : "text-[1.3rem]"}
      />
    </span>
  );
}

const menuItems: Array<{
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  { label: "Documentation", description: "The thinking behind the product", icon: BookOpen },
  { label: "Research API", description: "Apply for free, read-only access", icon: FileCode2 },
  { label: "About SameThing.", description: "A little more about the space", icon: Orbit },
  { label: "Contact", description: "samething@bot.cue.im", icon: MessageCircle },
];

function MenuItem({ item, onClose }: { item: (typeof menuItems)[number]; onClose: () => void }) {
  const Icon = item.icon;
  const content = (
    <>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background text-accent">
        <Icon className="h-4 w-4" strokeWidth={1.6} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm text-foreground">{item.label}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {item.description}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
    </>
  );

  if (
    item.label === "Documentation" ||
    item.label === "Research API" ||
    item.label === "About SameThing."
  ) {
    const to =
      item.label === "Documentation"
        ? "/documentation"
        : item.label === "Research API"
          ? "/research-api"
          : "/about";
    return (
      <Link
        to={to}
        onClick={onClose}
        className="group flex w-full items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
      >
        {content}
      </Link>
    );
  }

  return (
    <a
      href="mailto:samething@bot.cue.im"
      onClick={onClose}
      className="group flex w-full items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
    >
      {content}
    </a>
  );
}

function LandingMenu({ onClose }: { onClose: () => void }) {
  const [closing, setClosing] = useState(false);
  // Let the exit animation play before the menu unmounts.
  const close = () => {
    setClosing(true);
    window.setTimeout(onClose, 160);
  };
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousOverscrollBehavior = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscrollBehavior;
    };
  }, []);

  return (
    <div
      data-closing={closing || undefined}
      className="landing-menu-backdrop fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-background/75 px-3 pt-3 backdrop-blur-md"
    >
      <div className="landing-menu-panel mx-auto max-h-[calc(100dvh-1.5rem)] max-w-6xl overflow-y-auto overscroll-contain rounded-[2rem] border border-accent/25 bg-card shadow-[0_30px_100px_rgba(0,0,0,0.42)]">
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-4 sm:px-7">
          <div>
            <p className="text-[11px] uppercase tracking-[0.26em] text-accent">Explore</p>
            <p className="mt-1 font-serif text-2xl italic text-foreground">The public side.</p>
          </div>
          <button
            type="button"
            onClick={close}
            className="pressable grid h-10 w-10 place-items-center rounded-full border border-border bg-background text-foreground"
            aria-label="Close menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
          {menuItems.map((item) => (
            <MenuItem key={item.label} item={item} onClose={onClose} />
          ))}
          <Link
            to="/terms"
            search={{ minimal: "true" }}
            onClick={onClose}
            className="group flex items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background text-accent">
              <FileText className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-foreground">Terms of Service</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                The agreement for sharing this space
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/privacy"
            search={{ minimal: "true" }}
            onClick={onClose}
            className="group flex items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background text-accent">
              <LockKeyhole className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-foreground">Privacy Policy</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                What stays yours, and what does not
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/research-api-terms"
            search={{ minimal: "true" }}
            onClick={onClose}
            className="group flex items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background text-accent">
              <ScrollText className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-foreground">Terms of Research API</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                The rules for using the Research API
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
          <Link
            to="/faq"
            search={{ minimal: "true" }}
            onClick={onClose}
            className="group flex items-center gap-4 rounded-2xl border border-transparent p-3 text-left transition-colors hover:border-border hover:bg-background/50"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border/70 bg-background text-accent">
              <CircleHelp className="h-4 w-4" strokeWidth={1.6} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-foreground">FAQ</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Answers to the things people ask
              </span>
            </span>
            <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
        <div className="flex items-center justify-center gap-2 border-t border-border/70 px-5 py-4 sm:px-7">
          <Link
            to="/auth"
            search={{ mode: "signin" }}
            onClick={onClose}
            className="rounded-full border border-border px-4 py-2 text-xs text-muted-foreground transition-colors hover:border-accent/50 hover:text-foreground"
          >
            Sign in
          </Link>
          <Link
            to="/auth"
            search={{ mode: "signup" }}
            onClick={onClose}
            className="pressable rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-foreground"
          >
            Join
          </Link>
        </div>
      </div>
    </div>
  );
}

const SEARCH_VOCABULARY = [
  "Welcome",
  "Principles",
  "Language",
  "Quick start",
  "Things",
  "Quote of the Day",
  "Feed",
  "Discovery",
  "Search",
  "Same",
  "Nah",
  "Similarity",
  "Instant matching",
  "Matching",
  "Profile",
  "Identity",
  "Premium",
  "PremiumThing",
  "Credits",
  "Same Credits",
  "Notifications",
  "Inbox",
  "Appearance",
  "Themes",
  "Filters",
  "Achievements",
  "Reference",
  "Invitations",
  "Activity",
  "Archive",
  "Device",
  "Controls",
  "Comments",
  "Conversation",
  "MyThing",
  "MyQuote",
  "Cards",
  "Time Capsule",
  "Guide",
  "Community",
  "Standards",
  "Privacy",
  "Account",
  "Data",
  "Report",
  "Block",
  "Moderation",
  "Maintenance",
  "Parent",
  "Guardian",
  "Approval",
  "Research",
  "API",
  "Anonymous",
  "Anonymity",
  "Tags",
  "Draft",
  "Security",
  "Session",
  "Delete",
  "Support",
];

/** Completes the whole query only, so terms are never chained ("appearance search"). */
function getSuggestion(value: string): string {
  if (value.length < 2 || /\s$/.test(value)) return "";
  const lower = value.toLowerCase();
  const match = SEARCH_VOCABULARY.find(
    (entry) => entry.length > value.length && entry.toLowerCase().startsWith(lower),
  );
  return match ? match.slice(value.length) : "";
}

export function PublicLanding() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");

  const suggestion = getSuggestion(quickSearch);
  const acceptSuggestion = () => {
    if (!suggestion) return;
    setQuickSearch((current) => (current + suggestion).slice(0, 80));
  };

  const openQuickSearch = () => {
    const query = quickSearch.trim();
    navigate({ to: "/documentation", search: query ? { q: query, menu: "1" } : { menu: "1" } });
  };

  return (
    <div className="landing-page min-h-dvh overflow-x-hidden bg-background text-foreground">
      <div className="landing-noise pointer-events-none fixed inset-0 z-0" aria-hidden="true" />
      {menuOpen && <LandingMenu onClose={() => setMenuOpen(false)} />}

      <header className="relative z-20 border-b border-border/60 bg-background/72 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" aria-label="SameThing home">
            <LandingBrand size="sm" />
          </Link>
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="pressable grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border bg-card text-foreground"
            aria-label="Open menu"
            aria-expanded={menuOpen}
          >
            <Menu className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>
      </header>
      <div className="landing-search-row relative z-10 px-4 pt-4 sm:px-6 lg:px-8">
        <div className="landing-search-shell mx-auto flex w-full max-w-[22rem] items-center gap-2 rounded-full border border-border bg-card/70 px-4 py-3 shadow-sm transition-colors focus-within:border-accent/50 focus-within:bg-card">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.7} />
          <div className="relative min-w-0 flex-1">
            <input
              aria-label="Search in the documentation."
              value={quickSearch}
              onChange={(event) => setQuickSearch(event.target.value.slice(0, 80))}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  openQuickSearch();
                } else if (
                  (event.key === "Tab" || event.key === "ArrowRight") &&
                  suggestion &&
                  event.currentTarget.selectionStart === quickSearch.length
                ) {
                  event.preventDefault();
                  acceptSuggestion();
                }
              }}
              placeholder="Search in the documentation."
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="relative z-10 w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            />
            {suggestion && (
              <div
                className="pointer-events-none absolute inset-0 z-20 flex items-center overflow-hidden whitespace-pre text-sm"
                aria-hidden="true"
              >
                <span className="invisible">{quickSearch}</span>
                <button
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={acceptSuggestion}
                  className="pointer-events-auto cursor-pointer text-foreground/35"
                >
                  {suggestion}
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={openQuickSearch}
            className="shrink-0 rounded-full p-1 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Open search"
          >
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <main className="relative z-10">
        <section className="mx-auto max-w-6xl px-4 pb-8 pt-8 sm:px-6 sm:pb-10 sm:pt-12 lg:px-8 lg:pb-12 lg:pt-16">
          <div className="max-w-4xl">
            <h1 className="landing-reveal landing-reveal-delay-1 mt-5 max-w-3xl font-serif text-[clamp(2.75rem,7.5vw,5.25rem)] leading-[0.92] tracking-[-0.04em] text-foreground">
              You&apos;re not the
              <span className="block italic text-accent">only one.</span>
            </h1>
            <p className="landing-reveal landing-reveal-delay-2 mt-5 max-w-xl text-base leading-7 text-muted-foreground">
              A small place for the thoughts that usually stay in your head. Drop what you notice,
              find what resonates, and leave a little less alone than you arrived.
            </p>
            <div className="landing-reveal landing-reveal-delay-3 mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                to="/auth"
                search={{ mode: "signup" }}
                className="pressable inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground"
              >
                Step inside <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/about"
                className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm text-foreground transition-colors hover:border-accent/50"
              >
                About SameThing. <ArrowUpRight className="h-4 w-4 text-accent" />
              </Link>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="border-y border-border/60 bg-card/20">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
            <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
              <div>
                <h2 className="max-w-md font-serif text-3xl leading-tight text-foreground sm:text-4xl">
                  Notice. Drop. Recognise.
                </h2>
                <p className="mt-4 max-w-sm text-sm leading-6 text-muted-foreground">
                  Write a short Thing, see Same or Nah responses, and join the conversation when you
                  choose.
                </p>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  className="pressable mt-6 inline-flex items-center gap-2 text-sm text-accent transition-colors hover:text-foreground"
                >
                  Drop your first Thing <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="grid gap-6 sm:grid-cols-[1fr_0.9fr] sm:items-start">
                <ol className="relative space-y-6 before:absolute before:bottom-3 before:left-[1.05rem] before:top-3 before:w-px before:bg-border/80">
                  {[
                    [
                      "01",
                      "Notice something",
                      "A feeling, a pattern, a sentence you cannot shake.",
                    ],
                    [
                      "02",
                      "Drop a Thing",
                      "Give it a few honest words, anonymously or as yourself.",
                    ],
                    [
                      "03",
                      "See what resonates",
                      "Same, Nah, a comment or a quiet nod from someone you will never meet.",
                    ],
                  ].map(([number, title, description]) => (
                    <li key={number} className="landing-scroll-reveal relative flex gap-4">
                      <span className="relative z-10 grid h-[2.1rem] w-[2.1rem] shrink-0 place-items-center rounded-full border border-border bg-background font-serif text-sm italic text-accent">
                        {number}
                      </span>
                      <div className="min-w-0 pt-0.5">
                        <h3 className="font-serif text-xl leading-tight text-foreground">
                          {title}
                        </h3>
                        <p className="mt-1 text-sm leading-6 text-muted-foreground">
                          {description}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>

                <figure className="landing-scroll-reveal" aria-label="Example of a Thing">
                  <div className="rounded-2xl border border-border bg-background/70 p-4 shadow-[0_18px_50px_rgba(0,0,0,0.25)]">
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                      <span className="grid h-6 w-6 place-items-center rounded-full border border-border bg-card">
                        <Eye className="h-3 w-3" />
                      </span>
                      Example · anonymous
                    </div>
                    <p className="mt-3 font-serif text-xl leading-snug text-foreground">
                      “I am learning that rest can be a plan.”
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-2" aria-hidden="true">
                      <span className="rounded-xl bg-accent px-3 py-2 text-center text-xs font-medium text-accent-foreground">
                        Same
                      </span>
                      <span className="rounded-xl border border-border px-3 py-2 text-center text-xs text-muted-foreground">
                        Nah
                      </span>
                    </div>
                  </div>
                  <figcaption className="mt-2 text-center text-[11px] uppercase tracking-[0.16em] text-muted-foreground">
                    An example Thing in the room
                  </figcaption>
                </figure>
              </div>
            </div>

            <div className="mt-10 grid gap-3 border-t border-border/60 pt-6 sm:grid-cols-3">
              {[
                [Eye, "Browse freely", "Public Things and Quotes are open without an account."],
                [LockKeyhole, "Stay anonymous", "Post under your profile or without a name."],
                [MessageCircle, "Join when ready", "Vote or comment only when you want to."],
              ].map(([Icon, title, text]) => {
                const FactIcon = Icon as LucideIcon;
                return (
                  <div key={title as string} className="flex items-start gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border/80 bg-background/60 text-accent">
                      <FactIcon className="h-4 w-4" strokeWidth={1.6} />
                    </span>
                    <div>
                      <p className="text-sm text-foreground">{title as string}</p>
                      <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                        {text as string}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-serif text-3xl leading-tight text-foreground sm:text-4xl">
                Some thoughts arrive quietly.
              </h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                A few examples of the kinds of thoughts people might share here.
              </p>
            </div>
            <Link
              to="/auth"
              search={{ mode: "signup" }}
              className="pressable inline-flex items-center gap-1.5 text-sm text-accent transition-colors hover:text-foreground"
            >
              Read more in the room <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              ["Rest is not a reward I have to earn.", "Rest"],
              ["Some rooms feel loud even when nobody speaks.", "Feelings"],
              ["I miss versions of people that never existed.", "Memory"],
            ].map(([quote, tag]) => (
              <article
                key={quote}
                className="landing-scroll-reveal flex flex-col rounded-2xl border border-border bg-card/50 p-5"
              >
                <span className="w-fit rounded-full border border-border/80 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                  {tag}
                </span>
                <p className="mt-4 flex-1 font-serif text-xl leading-snug text-foreground">
                  “{quote}”
                </p>
                <div
                  className="mt-5 flex items-center gap-2 border-t border-border/60 pt-4"
                  aria-hidden="true"
                >
                  <span className="rounded-full bg-accent/15 px-3 py-1 text-xs text-accent">
                    Same
                  </span>
                  <span className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                    Nah
                  </span>
                  <MessageCircle className="ml-auto h-4 w-4 text-muted-foreground/60" />
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/70 bg-card/25">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-7 px-4 py-8 sm:px-6 lg:grid-cols-[1.1fr_1fr_1fr_1fr] lg:px-8 lg:py-10">
          <div className="col-span-2 lg:col-span-1">
            <Link to="/" aria-label="SameThing home" className="inline-flex items-center">
              <LandingBrand size="md" />
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-5 text-muted-foreground">
              “A quieter social space for the things that make us feel less alone.”
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Explore</p>
            <div className="mt-4 grid gap-2 text-sm text-muted-foreground">
              <Link to="/documentation" className="w-fit hover:text-foreground">
                Documentation
              </Link>
              <Link to="/research-api" className="w-fit hover:text-foreground">
                Research API
              </Link>
            </div>
          </div>
          <div className="lg:order-last">
            <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Policies</p>
            <div className="mt-4 grid gap-2 text-sm text-muted-foreground">
              <Link
                to="/terms"
                search={{ minimal: "true" }}
                className="w-fit hover:text-foreground"
              >
                Terms of Service
              </Link>
              <Link
                to="/privacy"
                search={{ minimal: "true" }}
                className="w-fit hover:text-foreground"
              >
                Privacy Policy
              </Link>
              <Link
                to="/research-api-terms"
                search={{ minimal: "true" }}
                className="w-fit hover:text-foreground"
              >
                Terms of Research API
              </Link>
            </div>
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.2em] text-accent">Support</p>
            <div className="mt-4 grid gap-2 text-sm text-muted-foreground">
              <a href="mailto:samething@bot.cue.im" className="w-fit hover:text-foreground">
                Contact
              </a>
              <Link to="/faq" search={{ minimal: "true" }} className="w-fit hover:text-foreground">
                FAQ
              </Link>
            </div>
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl flex-row items-center justify-between gap-2 border-t border-border/60 px-4 py-4 text-[10px] uppercase tracking-[0.15em] text-muted-foreground sm:px-6 lg:px-8">
          <span className="whitespace-nowrap">© {new Date().getFullYear()} SameThing.</span>
        </div>
      </footer>
    </div>
  );
}
