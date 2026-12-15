import { useAuth } from "@/hooks/use-auth";
import { LegalLinks } from "@/components/LegalLinks";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Archive,
  Award,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FileCode2,
  Heart,
  LockKeyhole,
  Menu,
  Orbit,
  Quote,
  Search,
  SlidersHorizontal,
  Smartphone,
  ShieldCheck,
  Sparkles,
  Target,
  Users,
  Vibrate,
} from "lucide-react";
import { Brand } from "@/components/Brand";
import { cn } from "@/lib/utils";
import { getSiteUrl } from "@/lib/site-url";

export const Route = createFileRoute("/documentation")({
  validateSearch: z.object({ q: z.string().max(80).optional(), menu: z.enum(["1"]).optional() }),
  head: () => ({
    meta: [
      { title: "Documentation · SameThing." },
      {
        name: "description",
        content: "A living guide to the quieter social space behind SameThing.",
      },
    ],
    links: [{ rel: "canonical", href: getSiteUrl("/documentation") }],
  }),
  component: DocumentationPage,
});

type DocPage = {
  id: string;
  title: string;
  eyebrow: string;
  icon: typeof BookOpen;
  intro: string;
  sections: Array<{
    heading: string;
    paragraphs?: string[];
    bullets?: string[];
  }>;
};

type DocGroup = {
  id: string;
  label: string;
  pages: DocPage[];
};

const DOC_GROUPS: DocGroup[] = [
  {
    id: "start",
    label: "Start here",
    pages: [
      {
        id: "welcome",
        title: "Welcome to SameThing.",
        eyebrow: "Start here / 01",
        icon: Sparkles,
        intro:
          "SameThing. is a quieter social space for the thoughts that usually stay in your head. It is built around noticing, sharing and recognising — without turning every feeling into a performance.",
        sections: [
          {
            heading: "The short version",
            paragraphs: [
              "Drop a Thing when you notice something. Write a Quote when one sentence is enough. Other people can respond with Same, Nah, a like or a thoughtful comment. The room is designed to feel human before it feels busy.",
              "You can browse the public side without an account. Signing in opens the social parts of the room: your Feed, your profile, your interactions and the tools that help you return to a thought later.",
            ],
          },
          {
            heading: "A small vocabulary",
            bullets: [
              "Thing — a short observation, feeling, idea or unfinished thought.",
              "Quote of the Day — a daily place to leave one sentence in your own words.",
              "Same / Nah — a lightweight response that shows where a thought lands with you.",
              "MyThing. / MyQuote. — shareable visual cards made from your own words.",
              "Same Credits — a reward balance for selected features and future product paths.",
            ],
          },
        ],
      },
      {
        id: "install",
        title: "Install & get around",
        eyebrow: "Start here",
        icon: Orbit,
        intro: "Use SameThing. in the browser or add it to your home screen.",
        sections: [
          {
            heading: "Install",
            bullets: [
              "Choose Install app or Add to Home Screen in your browser.",
              "An installed app gives the side menus more stable edge gestures.",
            ],
          },
          {
            heading: "Without an account",
            paragraphs: [
              "You can browse public Things and Quotes. Posting, voting, liking, commenting, following and reporting require sign-in.",
            ],
          },
        ],
      },
      {
        id: "principles",
        title: "Principles & language",
        eyebrow: "Start here / 02",
        icon: Orbit,
        intro:
          "The product language is intentionally small. Every label should make the room easier to understand, not louder.",
        sections: [
          {
            heading: "Before a post",
            paragraphs: [
              "SameThing. starts at the moment before an idea becomes a polished post. The interface gives unfinished thoughts enough structure to be shared, while leaving them close to the way they were found.",
            ],
          },
          {
            heading: "No performance required",
            paragraphs: [
              "There are no follower counts on the public landing, no pressure to publish perfectly and no requirement to reveal your name when an anonymous option is available. The system still uses clear controls for safety, ownership and moderation.",
            ],
          },
          {
            heading: "The visual language",
            bullets: [
              "Warm ivory and noir surfaces establish calm contrast.",
              "Rounded frames signal an object that can be opened or returned to.",
              "Serif display type is reserved for the thought itself and important moments.",
              "Motion is brief and physical: a response should feel acknowledged, never theatrical.",
            ],
          },
        ],
      },
      {
        id: "quick-start",
        title: "Quick start",
        eyebrow: "Start here / 03",
        icon: ArrowRight,
        intro:
          "You can understand the core loop in under a minute. The rest of the documentation explains the edges and the choices behind it.",
        sections: [
          {
            heading: "Three steps",
            bullets: [
              "Notice something you would normally keep to yourself.",
              "Drop it as a Thing or keep it to one sentence as a Quote of the Day.",
              "Return to the Feed and see what resonates with people you may never meet.",
            ],
          },
          {
            heading: "Your first session",
            paragraphs: [
              "After registration, the optional Guide explains the drop flow, Same/Nah and RareThing, and Inbox and Search in three short steps. You can skip it and revisit the key areas from the navigation at any time.",
              "The first-time Achievement tasks are designed to teach the room gently. Completing a task does not publish anything on your behalf; it only makes a Same Credit reward available for you to claim.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "core",
    label: "How it works",
    pages: [
      {
        id: "things",
        title: "Things",
        eyebrow: "How it works / 01",
        icon: FileCode2,
        intro:
          "A Thing is the main unit of SameThing.: a small, honest piece of noticing that does not need to become a full story.",
        sections: [
          {
            heading: "Writing a Thing",
            paragraphs: [
              "The Drop a Thing flow gives you a text area, up to three tags, an optional Confession or Question label, and separate choices for anonymity, visibility and comments. There is no separate Title field; a short display label is derived from the submitted text. Deterministic platform checks run before publication, and reports may be reviewed by human moderators. Premium users can get optional AI tag and Confession/Question type suggestions while drafting; AI does not review or classify posted Things.",
              "You remain the owner of your Thing. Your owner menu can include edit, share, report and delete actions according to ownership and the state of the content.",
            ],
          },
          {
            heading: "Drafts",
            paragraphs: [
              "Save as Draft keeps your unfinished Thing in this browser so you can reopen it from Drop a Thing on the same device. A draft stores its text, up to three tags, anonymity, whether comments are closed and an optional Confession or Question label.",
            ],
            bullets: [
              "Where it is saved: in your browser’s local storage, on the device you are using. It is not uploaded, not visible to anyone else and does not sync between devices or browsers.",
              "How to delete it: tap Delete in the Draft card on the Drop a Thing screen and confirm. Posting the Thing also removes the draft.",
              "It also disappears after 30 days, or when you clear this site’s data in your browser. On a shared device, delete the draft before you leave.",
              "You can keep up to 20 drafts per account in this browser. Drafts are not automatically published.",
            ],
          },
          {
            heading: "Schedule for later",
            paragraphs: [
              "Turn on Schedule for later, choose a date and time, then save the Thing. Scheduled posts appear in the Scheduled list on Drop a Thing: open one to edit it or use its delete control to cancel it before publication. If a scheduled post cannot be published, its list entry shows the reason.",
            ],
          },
          {
            heading: "What people can do",
            bullets: [
              "Same or Nah to show a lightweight reaction.",
              "Like a Thing without adding a comment.",
              "Open the comment view when comments are enabled.",
              "Share a MyThing. card or copy a direct link.",
            ],
          },
          {
            heading: "Who can see a Thing",
            paragraphs: [
              "Choose the audience separately for each Thing: Everyone means anyone can see it; Followers limits it to people who follow you; Only me keeps it private to you. The same audience choice can be set while creating or editing a Thing.",
            ],
          },
          {
            heading: "Who can comment",
            paragraphs: [
              "Comment permission is a separate choice from visibility. Everyone who can see the Thing may comment, only your followers may comment, or only you may comment. Close to comments is a stronger switch that disables the comment section for everyone while it is on.",
            ],
          },
          {
            heading: "Ownership and anonymity",
            paragraphs: [
              "An anonymous Thing still has an owner in the system for editing, deletion, moderation and account controls. Anonymous display hides the author identity from ordinary readers; it does not change who can see the Thing or remove the service’s owner association.",
            ],
          },
        ],
      },
      {
        id: "drafts",
        title: "Drafts & scheduling",
        eyebrow: "How it works",
        icon: Quote,
        intro: "Keep an unfinished Thing, or choose when it goes out.",
        sections: [
          {
            heading: "Drafts",
            bullets: [
              "Up to 20 drafts are kept in this browser only.",
              "A draft holds your text, up to three tags and your anonymity and comment choices.",
              "Opening a draft asks before replacing unsaved writing.",
            ],
          },
          {
            heading: "Scheduling",
            bullets: [
              "Turn on scheduling and pick a future date and time.",
              "Open a scheduled Thing again to change it before it is published.",
            ],
          },
        ],
      },
      {
        id: "quotes",
        title: "Quote of the Day",
        eyebrow: "How it works / 02",
        icon: Quote,
        intro:
          "Quote of the Day is a slower, one-sentence surface. Each day begins with a writing card when you have not shared a Quote yet, then lets you move through the Quotes already shared.",
        sections: [
          {
            heading: "One card at a time",
            paragraphs: [
              "Swipe horizontally to move between the empty writing card and the day’s published Quotes. The carousel uses full-width snap points so one gesture settles on one Quote instead of skipping ahead.",
              "Tap the writing card to open the composer. The card is the writing action; no separate Write yours button is required.",
            ],
          },
          {
            heading: "Quote controls",
            bullets: [
              "The three-dot menu holds edit, report, share and delete actions where applicable.",
              "Like and comment controls sit in the Quote footer.",
              "The author icon and username appear above the Quote when the author chooses to be visible.",
              "Your own Quote can be edited; another person’s Quote cannot be edited by you.",
            ],
          },
        ],
      },
      {
        id: "feed",
        title: "Feed & discovery",
        eyebrow: "How it works / 03",
        icon: Search,
        intro:
          "The Feed is the signed-in home for Things, Quotes and the small signals around them. Guest visitors see the public landing instead of the Feed.",
        sections: [
          {
            heading: "A feed with less pressure",
            paragraphs: [
              "The Feed combines recent thoughts with selected discovery surfaces such as Trending. It is not designed around infinite urgency; filters, language choices and notification controls help you decide how much room the feed takes in your day.",
            ],
          },
          {
            heading: "Trending and Boost",
            paragraphs: [
              "Boost MyThing. temporarily moves a Thing just below the newest head in the New feed. It does not rank a Thing above the newest arrivals and it never gives a Thing priority in Trending. Trending is driven by organic interest — votes, likes and comments — with a light recency balance. Free accounts spend Same Credits according to duration; active PremiumThing. accounts are exempt from the credit debit.",
            ],
          },
        ],
      },
      {
        id: "search",
        title: "Search & discovery",
        eyebrow: "How it works / 04",
        icon: Search,
        intro:
          "Search is a quick way to find a Thing by its words or tag, or to find a person by username.",
        sections: [
          {
            heading: "Three ways to search",
            bullets: [
              "Enter at least two characters to search Things by their text, title or tags.",
              "Start with # to look for a tag; one character after the symbol is enough.",
              "Start with @ to look for a username; one character after the symbol is enough.",
            ],
          },
          {
            heading: "Open a result",
            paragraphs: [
              "Search waits briefly while you type, then shows matching Things or profiles. Choose a Thing to open it, or choose a person to visit their profile. Results follow the visibility rules for the person viewing them.",
              "The Search page finds content and people in SameThing. The search box in this Documentation menu is separate and finds help pages instead.",
            ],
          },
          {
            heading: "Tags in the Feed",
            paragraphs: [
              "Tags also act as Feed filters. Choose and order the filter pills that appear beside New and Trending from Settings → Appearance. See Appearance & feed filters for the available choices.",
            ],
          },
        ],
      },
      {
        id: "same-nah",
        title: "Same, Nah & similarity",
        eyebrow: "How it works / 05",
        icon: Target,
        intro:
          "Same/Nah is a deliberately small response. It does not claim to measure a person; it shows one moment of resonance around one thought.",
        sections: [
          {
            heading: "The interaction",
            paragraphs: [
              "You can cast one current vote per Thing. You cannot vote Same or Nah on your own Thing, but you can like it. Repeated taps do not create duplicate vote rows.",
            ],
          },
          {
            heading: "Similarity is a guide",
            paragraphs: [
              "Find my twin compares how people voted on the same Things; matches update as you vote. Anonymous Things stay anonymous. It is a PremiumThing. discovery feature, not a diagnosis, identity claim or statement of compatibility.",
            ],
          },
          {
            heading: "RareThing & “You’re the only one”",
            paragraphs: [
              "A Thing can become RareThing. when it reaches the configured vote and similarity thresholds. “You’re the only one” is a separate status with a higher threshold. Both are recalculated from votes and can change after moderation or when invalid activity is removed.",
            ],
          },
        ],
      },
      {
        id: "instant-matching",
        title: "Instant matching",
        eyebrow: "How it works / 06",
        icon: Vibrate,
        intro:
          "Shake your phone at the same moment as another opted-in person to make a quick connection.",
        sections: [
          {
            heading: "Start a match",
            paragraphs: [
              "Instant matching is off by default. Turn it on under Settings → Activity & discovery → Instant matching. While you are signed in and SameThing. is open, shaking your phone starts a search; another person with the feature on must be shaking at the same time. Some devices ask for motion access before they can detect a shake.",
            ],
          },
          {
            heading: "Choose your filters",
            paragraphs: [
              "You can choose Anyone, Man or Woman, and set an age range. Both people’s filters apply to the match. Under-18s are only matched with under-18s, and blocked accounts are not matched.",
            ],
          },
          {
            heading: "What a match sees",
            paragraphs: [
              "A match sees your username, profile photo or icon, and bio, with a link to your profile. Motion readings are processed on your device to detect the shake and are not sent to SameThing. The service uses your account and the chosen filters to find an eligible match; you can switch the feature off at any time.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "account",
    label: "Your account",
    pages: [
      {
        id: "profile",
        title: "Profile & identity",
        eyebrow: "Your account / 01",
        icon: Users,
        intro:
          "Your profile is a compact record of how you show up in the room: username, selected icon, bio, plan and your own Things and Quotes.",
        sections: [
          {
            heading: "Public and private choices",
            paragraphs: [
              "A profile can be viewed through a username route when that profile is public. The profile view shows content and follower signals according to the visibility rules in the product. Account and privacy settings control sensitive choices such as notification preferences and deletion requests.",
            ],
          },
          {
            heading: "Profile icons",
            paragraphs: [
              "The icon list is a curated set of small glyphs. Some are marked as PremiumThing. options. Locked icons remain visible as part of the selection system but cannot be applied to a free account.",
            ],
          },
        ],
      },
      {
        id: "premium",
        title: "PremiumThing.",
        eyebrow: "Your account / 02",
        icon: Sparkles,
        intro:
          "PremiumThing. is a feature layer for people who want additional themes, icons and selected product capabilities. Payment activation is not currently live.",
        sections: [
          {
            heading: "What Premium can change",
            bullets: [
              "All premium app themes (Ember., Midnight., Paper., Moss., Plum., Ocean., Sunset., Crimson., Mocha., Rose. and Glacier.) and the full Premium profile-icon and share-card palette catalogue. Noir. is the free default theme.",
              "AI tag and Confession/Question type suggestions while drafting, up to 15 custom tags, Time Capsule, Find my twin, credit-free Boost on supported paths, and 25 Same Credits once per active month.",
              "A small visual marker on Premium-owned Things, using the current theme rather than a fixed color.",
            ],
          },
          {
            heading: "Payment status",
            paragraphs: [
              "The subscription area can hold plan and payment-method information for future use. Actual payment processing is disabled in this release; no card is charged through the current product flow.",
            ],
          },
        ],
      },
      {
        id: "credits",
        title: "Same Credits",
        eyebrow: "Your account / 03",
        icon: Heart,
        intro:
          "Same Credits are the product’s internal reward balance. They are not cash, do not represent a withdrawal right and currently unlock only selected feature paths.",
        sections: [
          {
            heading: "How credits arrive",
            bullets: [
              "Referral rewards are granted once per eligible new account.",
              "Achievement rewards become claimable when the task is completed.",
              "The Credit page shows the current balance, earned/spent totals, latest activity and prepared purchase options in one place.",
              "Active Premium accounts receive the published monthly Same Credit allowance once per active month.",
            ],
          },
          {
            heading: "How credits are spent",
            paragraphs: [
              "Free accounts can use Credits for Boost MyThing. durations, custom tags after the first one, and non-Premium share-card styles. Choosing or reordering Feed filter pills is free on every plan. Current costs are shown before a paid action; active PremiumThing. accounts are exempt on supported paths.",
              "A real saved Thing or Quote theme change by a non-Premium account uses 5 Credits for one of the last three palettes and adds 2 Credits when the font changes. Premium accounts save supported theme changes without a Credit debit. Selecting the current theme, previewing a style or cancelling does not charge.",
              "Time Capsule is a PremiumThing. feature. Ideas such as capsule replays or a one-time profile aura are labelled as shaping only; they are not active or chargeable features until the product says otherwise.",
            ],
          },
        ],
      },
      {
        id: "notifications",
        title: "Notifications & inbox",
        eyebrow: "Your account / 04",
        icon: CircleHelp,
        intro:
          "Inbox signals are meant to help you return to a conversation, not to create constant pressure.",
        sections: [
          {
            heading: "Controls",
            bullets: [
              "Notification preferences can be adjusted by category: Same votes, Nah votes, likes, comments and replies, Quote activity, mentions, “You’re the only one”, People you watch and system messages.",
              "Silent mode pauses Inbox badges and browser alerts and switches every category off except System messages. Your previous choices are restored when Silent mode is turned off; account-security and legal notices stay in your Inbox without alerts.",
              "Follow and watcher updates can be turned off without removing the underlying relationship.",
              "The selected 24-hour, 7-day, 15-day or 30-day window controls Inbox visibility. Expired notification records are removed in the next daily cleanup, which can take up to about one extra day.",
              "Unread indicators disappear when the relevant surface has been read or claimed.",
            ],
          },
          {
            heading: "Web App delivery",
            paragraphs: [
              "The Web App notification control requests permission only after an explicit tap. Once enabled, newly fetched Inbox items are deduplicated locally on that device and handed to the browser or installed PWA service worker with their safe deep link.",
              "The current release is designed for an authenticated app session and does not claim closed-browser delivery. Full background Push API delivery would require a separately configured subscription, server key and event-delivery service.",
            ],
          },
        ],
      },
      {
        id: "saved",
        title: "Saved, archived & undo",
        eyebrow: "Your account",
        icon: SlidersHorizontal,
        intro: "Where your past actions live and how to reverse them.",
        sections: [
          {
            heading: "History",
            paragraphs: [
              "Open Settings → Account settings → My activity to see Likes, Votes, Comments and Saved Things, and undo each from its row.",
            ],
          },
          {
            heading: "Archive",
            bullets: [
              "Archived Things are visible only to you.",
              "Restore within 30 days; after that they are deleted for good.",
              "Permanent deletion also removes votes and comments.",
            ],
          },
        ],
      },
      {
        id: "appearance",
        title: "Appearance & feed filters",
        eyebrow: "Your account / 05",
        icon: SlidersHorizontal,
        intro:
          "Choose the look of SameThing. and shape which tags appear beside New and Trending in your Feed.",
        sections: [
          {
            heading: "Tune your Feed",
            paragraphs: [
              "Open Settings → Appearance to add, remove or reorder up to 20 Feed filter pills. You can choose from available tags or add a custom tag; the pills appear next to New and Trending. Choosing or reordering pills is free. A custom tag may use Same Credits depending on your plan; the cost is shown before it is saved.",
            ],
          },
          {
            heading: "Mode, contrast and theme",
            bullets: [
              "Light, Dark and System mode are saved on this device. High contrast can be switched on or set to follow your device.",
              "Your theme palette is saved to your profile and can follow you across devices; the selected color mode determines when it appears.",
              "Standard is the available Feed layout. Comfortable and Compact layouts are still in development.",
              "Choose the Feed language from Settings, separately from Appearance.",
            ],
          },
        ],
      },
      {
        id: "achievements",
        title: "Achievements",
        eyebrow: "Your account / 06",
        icon: Award,
        intro:
          "Small actions in the room can unlock Same Credits through one-time, daily and weekly tasks.",
        sections: [
          {
            heading: "Complete, then claim",
            paragraphs: [
              "Open Settings → Activity & discovery → Achievements to see each task, its progress and its reward. Completing a task makes its reward claimable; tap the reward on that card to add the Same Credits to your balance. A task never posts or shares anything for you.",
            ],
          },
          {
            heading: "Task cycles",
            bullets: [
              "First-time achievements can be claimed once.",
              "Daily tasks become available again on the next day; weekly tasks return the following week.",
              "A reward cannot be claimed twice in the same task cycle. Claimed rewards appear in your Same Credit balance and activity.",
            ],
          },
        ],
      },
      {
        id: "reference",
        title: "Reference & invitations",
        eyebrow: "Your account / 07",
        icon: Users,
        intro: "A Reference ID lets a new SameThing. account connect an invitation to its inviter.",
        sections: [
          {
            heading: "Share your ID",
            paragraphs: [
              "Open Settings → Account settings → Reference and copy your Reference ID. When a new person applies it to their account, they receive 5 Same Credits and you receive 10. The Reference page shows successful referrals and your credit balance.",
            ],
          },
          {
            heading: "One use per new account",
            bullets: [
              "A Reference ID can be applied once per eligible new account.",
              "You cannot apply your own code, and a code already used on an account cannot be applied again.",
              "Referral rewards are recorded in the Same Credits ledger; they are not cash.",
            ],
          },
        ],
      },
      {
        id: "my-activity",
        title: "My activity & archive",
        eyebrow: "Your account / 08",
        icon: Archive,
        intro:
          "My activity keeps your past interactions and archived Things together, with ways to undo or restore them.",
        sections: [
          {
            heading: "Your interactions",
            paragraphs: [
              "Open Settings → Account settings → My activity. The history tabs show your Likes, Votes, Comments and Saved Things. You can unlike, remove a vote, delete your comment or unsave a Thing from its row; deleting a comment asks you to confirm.",
            ],
          },
          {
            heading: "Archived Things",
            paragraphs: [
              "Archived Things are visible only to you. Restore one within 30 days to return it to your account; after that it is deleted for good. You can also permanently delete an archived Thing sooner. Permanent deletion removes its votes and comments as well.",
            ],
          },
        ],
      },
      {
        id: "device-controls",
        title: "Device controls",
        eyebrow: "Your account / 09",
        icon: Smartphone,
        intro:
          "Device controls are local preferences for the browser or device you are using, not account-wide settings.",
        sections: [
          {
            heading: "Choose what helps",
            bullets: [
              "Screen shield frosts the page after five minutes of inactivity; double-tap to reveal it.",
              "Data saver on phones loads profile photos only after you tap them.",
              "Haptic feedback adds gentle vibration to selections and controls on supported devices.",
            ],
          },
          {
            heading: "Where to change them",
            paragraphs: [
              "Find these switches under Settings → Account settings → Device controls. Each preference is saved on that device. Instant matching has its own on/off switch and filters under Settings → Activity & discovery.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "create",
    label: "Create & return",
    pages: [
      {
        id: "comments",
        title: "Comments & conversation",
        eyebrow: "Create & return / 01",
        icon: Heart,
        intro:
          "Comments add a little more context to a Thing or Quote. The comment surface is intentionally similar across both content types.",
        sections: [
          {
            heading: "Comment controls",
            bullets: [
              "On a public Thing with comments open, anyone who can see it can read the comments. The separate comment audience controls who may add a comment, not who may read a visible thread; Thing visibility still controls who can see the Thing.",
              "When an owner closes comments, the whole section—including older comments—is hidden from everyone until reopened. Quotes do not currently have a close-comments setting or a separate comment audience.",
              "Your own comments can be edited or deleted from the edit control.",
              "Edited comments show a compact Edited marker next to the time.",
              "Report and moderation paths remain available when a comment breaks the room’s rules.",
            ],
          },
          {
            heading: "A good comment",
            paragraphs: [
              "A good comment responds to what was actually written. It does not need to be long. Curiosity, specificity and restraint are more useful here than trying to win a thread.",
            ],
          },
        ],
      },
      {
        id: "sharing",
        title: "MyThing. & MyQuote. cards",
        eyebrow: "Create & return / 02",
        icon: ArrowRight,
        intro:
          "Every shareable Thing or Quote can become a visual card designed for direct sharing or saving.",
        sections: [
          {
            heading: "Share flow",
            paragraphs: [
              "Open the three-dot menu on your Thing or Quote and choose Share. The share surface can copy a link, create a card and expose supported platform actions. The exported Story card uses a 1080×1920 composition; Post cards remain available where the share surface supports them.",
            ],
          },
          {
            heading: "Ownership rules",
            bullets: [
              "You can share your own content and public content according to the current surface.",
              "Edit and delete remain owner-only actions.",
              "Report is hidden for the owner of the reported Thing and remains available for other viewers.",
            ],
          },
          {
            heading: "MyQuote. alignment and attribution",
            paragraphs: [
              "MyQuote. Story and Post cards use the same outer frame, header axis, text block, attribution divider, footer and orbital mark system as MyThing. The quote text uses dynamic line wrapping and font fitting so a longer Quote can stay inside the same safe area without clipping.",
              "Your own visible Quote is labelled as MyQuote.; another person’s public Quote uses a shared-from attribution, and an anonymous Quote remains anonymous. Theme controls are shared with MyThing. and follow the Premium-versus-Credit rule described in Your account / Same Credits.",
            ],
          },
        ],
      },
      {
        id: "time-capsule",
        title: "Time Capsule",
        eyebrow: "Create & return / 03",
        icon: LockKeyhole,
        intro:
          "Time Capsule lets you seal a Thing for a future version of yourself. It is a return mechanic, not a public post type.",
        sections: [
          {
            heading: "Credit rules",
            paragraphs: [
              "Time Capsule is a PremiumThing. feature. Active PremiumThing. accounts can seal capsules without spending Same Credits; free accounts see an upgrade notice instead of the capsule form.",
            ],
          },
          {
            heading: "Privacy",
            paragraphs: [
              "A capsule is associated with the account that created it. Opening is controlled by the capsule’s configured time and the account’s access. Deleting an account follows the data-request and retention rules in Account & privacy.",
            ],
          },
        ],
      },
      {
        id: "guide",
        title: "The Guide",
        eyebrow: "Create & return / 04",
        icon: BookOpen,
        intro:
          "The optional Guide is a small onboarding service that introduces the room without taking over the screen.",
        sections: [
          {
            heading: "Controls",
            bullets: [
              "Next moves through the current introduction.",
              "Back returns to the previous card.",
              "Skip closes the Guide without changing your account.",
              "The Guide does not open from incidental text selection or long-press gestures.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "trust",
    label: "Trust & safety",
    pages: [
      {
        id: "community",
        title: "Community standards",
        eyebrow: "Trust & safety / 01",
        icon: ShieldCheck,
        intro:
          "SameThing. is built for honest observations, not for harassment, threats, impersonation or targeted abuse.",
        sections: [
          {
            heading: "Do",
            bullets: [
              "Write from your own experience.",
              "Disagree with the thought rather than attacking the person.",
              "Use anonymity as a privacy tool, not as permission to harm.",
              "Report content that needs moderator attention.",
            ],
          },
          {
            heading: "Do not",
            bullets: [
              "Threaten, stalk, dox or expose private information.",
              "Manipulate reactions or overwhelm the room through coordinated activity.",
              "Publish content that is illegal, exploitative or designed to cause direct harm.",
              "Evade moderation or account restrictions through another account.",
            ],
          },
        ],
      },
      {
        id: "privacy",
        title: "Privacy & account data",
        eyebrow: "Trust & safety / 02",
        icon: LockKeyhole,
        intro:
          "Privacy is not a single switch. SameThing. separates public presentation, account ownership, notifications and formal data requests.",
        sections: [
          {
            heading: "Your controls",
            bullets: [
              "Choose whether a Thing or Quote presents your name when the feature allows it.",
              "Manage follows, watchers, notifications and account access from Settings.",
              "Submit an account deletion or data-export request from Account & privacy.",
              "Review Terms, Privacy and FAQ from the public or authenticated surfaces.",
            ],
          },
          {
            heading: "Requests",
            paragraphs: [
              "Data exports can be requested once every 30 days. Account deletion is scheduled for 30 days and completes automatically when there is no new login; you can cancel during that window. Some records may be retained where required or permitted by applicable law; see the Privacy Policy.",
            ],
          },
        ],
      },
      {
        id: "reporting",
        title: "Report, block & moderation",
        eyebrow: "Trust & safety / 03",
        icon: ShieldCheck,
        intro:
          "Reporting sends a concern to the moderation team. Blocking changes your own view and interaction surface; it is not a public verdict.",
        sections: [
          {
            heading: "What happens after a report",
            paragraphs: [
              "A report can identify a Thing, Quote, comment or user and include a reason. The moderation team reviews the concern and may remove content or restrict an account when appropriate.",
              "If an action affects your content or account, we may notify you in your inbox.",
            ],
          },
        ],
      },
      {
        id: "support",
        title: "Contact support",
        eyebrow: "Trust & safety",
        icon: Orbit,
        intro: "Tell the team what went wrong and get a reply.",
        sections: [
          {
            heading: "Before sending",
            bullets: [
              "Write a short subject (up to 120 characters).",
              "Describe what happened (up to 3,000 characters).",
              "Add the email address for our reply.",
              "Optionally attach one image of up to 3 MB.",
            ],
          },
          {
            heading: "After sending",
            paragraphs: [
              "The reply is sent to your email, and your Inbox lets you know when it has been sent.",
            ],
          },
        ],
      },
      {
        id: "troubleshooting",
        title: "Troubleshooting",
        eyebrow: "Trust & safety",
        icon: Orbit,
        intro: "Quick checks for common problems.",
        sections: [
          {
            heading: "The page or icon looks old",
            bullets: [
              "Reload the page.",
              "For an installed app, remove it and add it again to refresh its icon.",
            ],
          },
          {
            heading: "A draft is missing",
            paragraphs: [
              "Drafts stay on one device and browser. They are removed when you post, delete them, clear site data or after 30 days.",
            ],
          },
          {
            heading: "Still stuck",
            paragraphs: [
              "Contact support with the page you were on and what you expected to happen.",
            ],
          },
        ],
      },
      {
        id: "maintenance",
        title: "Maintenance",
        eyebrow: "Trust & safety / 04",
        icon: Orbit,
        intro:
          "A maintenance pause can make the full service or a feature temporarily unavailable. It does not delete content or change account ownership.",
        sections: [
          {
            heading: "Two levels",
            bullets: [
              "A maintenance notice may temporarily replace the full service or an affected page.",
              "Some parts of the service may remain available while another feature is paused.",
              "Existing content and account ownership are not changed by a maintenance pause.",
            ],
          },
        ],
      },
      {
        id: "parent-approval",
        title: "Parent & guardian approval",
        eyebrow: "Trust & safety / 05",
        icon: ShieldCheck,
        intro:
          "People under the general minimum age need a parent or guardian’s verified approval before the account can open.",
        sections: [
          {
            heading: "The age gate",
            paragraphs: [
              "The general minimum age is 15. A person younger than 15 can use SameThing. only after a parent or guardian approves and the request is reviewed. Any higher local minimum age or parental-authorisation rule still applies.",
            ],
          },
          {
            heading: "How approval works",
            bullets: [
              "During registration, send a photo of the front of a parent or guardian’s ID card, taken with the camera or chosen from the gallery, and confirm they are at least 18 and agree. ID and serial numbers may be covered.",
              "An authorised reviewer checks the photo. The account opens only after approval; if the photo is unreadable, you see the reason and can send a new one.",
            ],
          },
          {
            heading: "The ID photo",
            paragraphs: [
              "The photo is stored privately, can be opened only by authorised administrators, and is deleted after the request is approved or rejected. It is not sent by email. See Privacy & account data for the related information and retention details.",
            ],
          },
        ],
      },
    ],
  },
  {
    id: "api",
    label: "API & research",
    pages: [
      {
        id: "api-status",
        title: "Research API",
        eyebrow: "API & research / 01",
        icon: FileCode2,
        intro:
          "A small, read-only API for approved researchers. It is free for the first period and serves metadata and anonymous aggregates.",
        sections: [
          {
            heading: "Applying",
            paragraphs: [
              "Open Research API from the landing-page menu or footer, describe what you will study, leave an email address or phone number, choose the scopes and plan, and accept the Terms of Research API. No account is needed to apply. Requests are reviewed by hand. If one is approved, a scoped key appears in your API Dashboard once you sign in with the same email; no key is issued before approval.",
            ],
          },
          {
            heading: "What is available",
            bullets: [
              "GET /api/v1/health and /api/v1/openapi.json: public, no key and no API Tokens.",
              "GET /api/v1/metadata (metadata:read): version, limits and dataset policy. 1 API Token.",
              "GET /api/v1/metrics (aggregates:read): coarse, privacy-safe aggregate metrics. 2 API Tokens.",
              "GET /api/v1/community (aggregates:read): anonymous account totals with gender and age breakdowns; small groups are withheld. 5 API Tokens.",
            ],
            paragraphs: [
              "Things and Quotes data cannot be pulled for now. Their routes answer 503 dataset_unavailable and use no API Tokens, and their scopes cannot be requested.",
            ],
          },
          {
            heading: "Using a key",
            paragraphs: [
              "Send the key as a Bearer token in the Authorization header. Keep it secret; it is personal to your workspace.",
            ],
            bullets: [
              "401 means the key is missing, invalid or inactive; 403 means the scope was not granted.",
              "402 api_credits_exhausted means the workspace has no API Tokens left; 429 rate_limited means a plan limit was reached, so respect Retry-After.",
            ],
          },
          {
            heading: "Plans, API Tokens and cost",
            bullets: [
              "Hobby: 20/min, 500/day, 2,000 API Tokens per month.",
              "Standard: 60/min, 2,000/day, 10,000 API Tokens per month.",
              "Researcher: 30/min, 1,000/day, 30,000 API Tokens per month.",
              "Enterprise: agreed with each company.",
            ],
            paragraphs: [
              "The first period is free and nothing can be bought. API Tokens are separate from Same Credits and Premium.",
            ],
          },
          {
            heading: "Rules",
            paragraphs: [
              "Everyone who applies for or uses the Research API must accept the Terms of Research API. They cover permitted use, what you must not do (including trying to identify people), key security, limits and how access can end.",
            ],
          },
        ],
      },
    ],
  },
];

const ALL_DOC_PAGES = DOC_GROUPS.flatMap((group) => group.pages);

function DocumentationPage() {
  const { q: initialQuery, menu } = Route.useSearch();
  const [activeId, setActiveId] = useState("welcome");
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(DOC_GROUPS.map((group) => [group.id, group.id === "start"])),
  );
  const touchStartX = useRef<number | null>(null);
  const previewCloseTimer = useRef<number | null>(null);

  useEffect(() => {
    setQuery(initialQuery ?? "");
  }, [initialQuery]);

  useEffect(() => {
    if (menu === "1") setSidebarOpen(true);
  }, [menu]);

  useEffect(() => {
    if (!sidebarOpen) return;
    if (window.matchMedia("(min-width: 1024px)").matches) return;
    const previousOverflow = document.body.style.overflow;
    const previousOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = "hidden";
    document.body.style.overscrollBehavior = "none";
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.overscrollBehavior = previousOverscroll;
    };
  }, [sidebarOpen]);

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 1023px)");
    const seenKey = "samething:documentation-sidebar-preview:v2";
    if (!mobile.matches) return;
    try {
      if (window.localStorage.getItem(seenKey)) return;
      window.localStorage.setItem(seenKey, "done");
    } catch {
      return;
    }
    const openTimer = window.setTimeout(() => setSidebarOpen(true), 600);
    previewCloseTimer.current = window.setTimeout(() => setSidebarOpen(false), 2200);
    return () => {
      window.clearTimeout(openTimer);
      if (previewCloseTimer.current !== null) {
        window.clearTimeout(previewCloseTimer.current);
        previewCloseTimer.current = null;
      }
    };
  }, []);

  const keepSidebarOpenOnInteraction = () => {
    if (previewCloseTimer.current !== null) {
      window.clearTimeout(previewCloseTimer.current);
      previewCloseTimer.current = null;
    }
  };

  const activePage = useMemo(
    () => ALL_DOC_PAGES.find((page) => page.id === activeId) ?? ALL_DOC_PAGES[0],
    [activeId],
  );
  const activeIndex = ALL_DOC_PAGES.findIndex((page) => page.id === activePage.id);
  const previousPage = ALL_DOC_PAGES[activeIndex - 1];
  const nextPage = ALL_DOC_PAGES[activeIndex + 1];
  const filteredGroups = DOC_GROUPS.map((group) => ({
    ...group,
    pages: group.pages.filter((page) =>
      `${page.title} ${page.eyebrow} ${page.intro} ${page.sections
        .map(
          (section) =>
            `${section.heading} ${(section.paragraphs ?? []).join(" ")} ${(section.bullets ?? []).join(" ")}`,
        )
        .join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    ),
  })).filter((group) => group.pages.length > 0);

  const selectPage = (id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div
      className="min-h-dvh bg-background text-foreground"
      onTouchStart={(event) => {
        const start = event.touches[0]?.clientX ?? 999;
        const edgeSwipe = !sidebarOpen && start <= 28;
        const sidebarSwipe =
          sidebarOpen && event.target instanceof Element && Boolean(event.target.closest("aside"));
        if (edgeSwipe || sidebarSwipe) keepSidebarOpenOnInteraction();
        touchStartX.current = edgeSwipe || sidebarSwipe ? start : null;
      }}
      onTouchEnd={(event) => {
        if (touchStartX.current === null) return;
        const end = event.changedTouches[0]?.clientX ?? touchStartX.current;
        if (!sidebarOpen && end - touchStartX.current > 64) setSidebarOpen(true);
        if (sidebarOpen && touchStartX.current - end > 64) setSidebarOpen(false);
        touchStartX.current = null;
      }}
    >
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/88 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" aria-label="SameThing home" className="inline-flex items-center gap-2.5">
            <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full border border-border/90 bg-[#f1f1ef] p-0">
              <img
                src="/pp-logo.png"
                alt="SameThing. mark"
                className="h-full w-full object-contain"
              />
            </span>
            <Brand size="sm" showMark={false} />
          </Link>
          <div className="hidden items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-muted-foreground sm:flex">
            <span>Documentation</span>
            <span className="text-accent">/</span>
            <span>{ALL_DOC_PAGES.length} pages</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-2.5 text-xs text-foreground transition-colors hover:border-accent/50 hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to the room
            </Link>
            <button
              type="button"
              aria-label={sidebarOpen ? "Close documentation menu" : "Open documentation menu"}
              aria-expanded={sidebarOpen}
              onClick={() => {
                keepSidebarOpenOnInteraction();
                setSidebarOpen((open) => !open);
              }}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-background/60 text-foreground transition-colors hover:border-accent/50 hover:text-accent lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close documentation menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-background/45 backdrop-blur-[2px] lg:hidden"
        />
      )}
      <div className="mx-auto grid max-w-[90rem] lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          onPointerDown={keepSidebarOpenOnInteraction}
          onKeyDown={keepSidebarOpenOnInteraction}
          className={cn(
            "fixed inset-y-0 left-0 z-50 w-[min(18rem,88vw)] overflow-y-auto border-r border-border/70 bg-card/95 pt-[4.1rem] shadow-2xl transition-transform duration-[350ms] ease-in-out motion-reduce:transition-none lg:sticky lg:top-[4.1rem] lg:block lg:h-[calc(100dvh-4.1rem)] lg:w-auto lg:translate-x-0 lg:overflow-y-auto lg:bg-card/20 lg:pt-0 lg:shadow-none",
            sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
          )}
        >
          <div className="p-4 sm:p-5">
            <label className="landing-search-shell flex items-center gap-2 rounded-xl border border-border bg-background/70 px-3 py-2">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search docs"
                className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
              />
            </label>
            <nav className="mt-5 space-y-4" aria-label="Documentation sections">
              {filteredGroups.map((group) => {
                const expanded = query.trim().length > 0 || expandedGroups[group.id] === true;
                return (
                  <div key={group.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedGroups((current) => ({ ...current, [group.id]: !expanded }))
                      }
                      className="flex w-full items-center justify-between px-2 text-left text-[11px] uppercase tracking-[0.2em] text-accent"
                      aria-expanded={expanded}
                    >
                      {group.label}
                      <ChevronDown
                        className={cn(
                          "h-3.5 w-3.5 transition-transform",
                          !expanded && "-rotate-90",
                        )}
                      />
                    </button>
                    {expanded && (
                      <div className="mt-1.5 space-y-0.5">
                        {group.pages.map((page) => {
                          const Icon = page.icon;
                          const active = page.id === activePage.id;
                          return (
                            <button
                              key={page.id}
                              type="button"
                              onClick={() => selectPage(page.id)}
                              className={cn(
                                "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors",
                                active
                                  ? "bg-accent/10 text-foreground"
                                  : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                              )}
                              aria-current={active ? "page" : undefined}
                            >
                              <Icon
                                className={cn("h-3.5 w-3.5 shrink-0", active && "text-accent")}
                              />
                              <span className="min-w-0 flex-1 truncate">{page.title}</span>
                              {active && <ChevronRight className="h-3 w-3 text-accent" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
            {filteredGroups.length === 0 && (
              <p className="mt-5 px-2 text-xs leading-5 text-muted-foreground">
                No page matches that search yet.
              </p>
            )}
          </div>
          <div className="border-t border-border/60 p-4 sm:p-5">
            {user ? (
              <Link
                to="/"
                onClick={() => setSidebarOpen(false)}
                className="flex items-center justify-center gap-2 rounded-full border border-border bg-background/60 px-3 py-2.5 text-xs text-foreground transition-colors hover:border-accent/50 hover:text-accent"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back to the room
              </Link>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <Link
                  to="/auth"
                  search={{ mode: "signin" }}
                  onClick={() => setSidebarOpen(false)}
                  className="rounded-full border border-border px-4 py-2 text-xs text-muted-foreground transition-colors hover:border-accent/50 hover:text-foreground"
                >
                  Sign in
                </Link>
                <Link
                  to="/auth"
                  search={{ mode: "signup" }}
                  onClick={() => setSidebarOpen(false)}
                  className="pressable rounded-full bg-accent px-4 py-2 text-xs font-medium text-accent-foreground"
                >
                  Join
                </Link>
              </div>
            )}
          </div>
        </aside>

        <main className="min-w-0">
          <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8 sm:py-14 lg:px-14 lg:py-16">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-accent">
              <BookOpen className="h-3.5 w-3.5" /> {activePage.eyebrow}
            </div>
            <h1 className="mt-4 max-w-3xl font-serif text-4xl leading-[0.98] tracking-[-0.035em] text-foreground sm:text-6xl">
              {activePage.title}
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">
              {activePage.intro}
            </p>

            <div className="mt-10 space-y-10">
              {activePage.sections.map((section) => (
                <section key={section.heading} className="border-t border-border/70 pt-5">
                  <h2 className="font-serif text-2xl italic text-foreground sm:text-3xl">
                    {section.heading}
                  </h2>
                  {section.paragraphs?.map((paragraph) => (
                    <p
                      key={paragraph}
                      className="mt-3 max-w-3xl text-sm leading-7 text-muted-foreground sm:text-[15px]"
                    >
                      {paragraph}
                    </p>
                  ))}
                  {section.bullets && (
                    <ul className="mt-4 grid gap-2.5">
                      {section.bullets.map((bullet) => (
                        <li
                          key={bullet}
                          className="flex items-start gap-3 text-sm leading-6 text-muted-foreground sm:text-[15px]"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>

            <div className="mt-14 grid gap-3 border-t border-border/70 pt-5 sm:grid-cols-2">
              {previousPage ? (
                <button
                  type="button"
                  onClick={() => selectPage(previousPage.id)}
                  className="group rounded-2xl border border-border bg-card/40 p-4 text-left hover:border-accent/40"
                >
                  <span className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                    previous
                  </span>
                  <span className="mt-2 flex items-center gap-2 text-sm text-foreground">
                    <ArrowLeft className="h-3.5 w-3.5 text-accent transition-transform group-hover:-translate-x-0.5" />
                    {previousPage.title}
                  </span>
                </button>
              ) : (
                <div />
              )}
              {nextPage && (
                <button
                  type="button"
                  onClick={() => selectPage(nextPage.id)}
                  className="group rounded-2xl border border-border bg-card/40 p-4 text-left hover:border-accent/40 sm:text-right"
                >
                  <span className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
                    next
                  </span>
                  <span className="mt-2 flex items-center justify-start gap-2 text-sm text-foreground sm:justify-end">
                    {nextPage.title}
                    <ArrowRight className="h-3.5 w-3.5 text-accent transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              )}
            </div>
          </div>
        </main>
      </div>

      <footer className="border-t border-border/70 bg-card/20">
        <div className="mx-auto max-w-[90rem] px-5 py-6 sm:px-8 lg:px-14">
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
