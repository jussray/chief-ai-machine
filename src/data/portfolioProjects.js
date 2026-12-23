// Founder project/pricing feed for Chief AI (Dec 22, 2026).
// Data only: grants no pricing, checkout, billing, publication, merge,
// deploy, or provider authority. SUGGESTED-NEW / UNAPPROVED / UNDECIDED /
// NOT-FOR-SALE entries must never render as live prices. Public surfaces
// show visibility=public projects with EXISTING-CANON prices only;
// founder view carries gates. Chief parity sign-in/create-account flow
// is unchanged by this feed.
export const PORTFOLIO_PROJECTS_PRICING = {
  "authority": "Founder project/pricing feed. Data only: grants no pricing, checkout, billing, publication, merge, deploy, or provider authority. Nothing here is sellable in-app until its gate is witnessed and the founder taps the exact price.",
  "observedAt": "2026-12-22",
  "priceTags": [
    "EXISTING-CANON",
    "SUGGESTED-NEW",
    "UNAPPROVED",
    "UNDECIDED",
    "NOT-FOR-SALE"
  ],
  "projects": [
    {
      "gate": "Lead collection witness before form-yes; manual email/DM yes today.",
      "name": "Juss & Co Services",
      "pricing": [
        {
          "amountUsd": [
            49,
            149,
            399
          ],
          "offer": "Quick Audit / Fix Sprint / Build Sprint",
          "period": "one-time",
          "tag": "EXISTING-CANON"
        }
      ],
      "repository": "jussray/jussray",
      "sellableInApp": false,
      "slug": "juss-and-co-services",
      "status": "manual-yes-live",
      "visibility": "public"
    },
    {
      "auth": "Parity sign-in/create-account flow; founder view never reaches public users.",
      "gate": "Founder picks renewal ($19 suggested vs $29 alt); auth + durable sync + entitlement witnessed before charging.",
      "name": "Chief AI",
      "pricing": [
        {
          "amountUsd": [
            49,
            149,
            399
          ],
          "offer": "Working session via Juss & Co services",
          "period": "one-time",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 1,
          "offer": "Chief app, first month",
          "period": "first-month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 19,
          "offer": "Chief app renewal",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/chief-ai-machine",
      "sellableInApp": false,
      "slug": "chief-ai",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Activation HOLD: deploy gates, provenance ruling, founder/public view separation witnessed. Standalone product; never presented as the company or as containing StoryEngine.",
      "name": "Founder Control Room",
      "pricing": [
        {
          "amountUsd": 1,
          "offer": "FCR Operator, first month",
          "period": "first-month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 29,
          "offer": "FCR Operator renewal",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        },
        {
          "amountUsd": 79,
          "offer": "FCR Studio/Team",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/founder-control-room",
      "sellableInApp": false,
      "slug": "founder-control-room",
      "status": "activation-hold",
      "visibility": "founder-and-public-separated"
    },
    {
      "gate": "Never charge teens for safety. Main green + credential/drift gates before any paid tier.",
      "name": "Se'kret Bip",
      "pricing": [
        {
          "amountUsd": 0,
          "offer": "Bip core",
          "period": "free",
          "tag": "SUGGESTED-NEW"
        },
        {
          "amountUsd": 6.99,
          "offer": "Bip Parents renewal after $1 first month",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/Sekret-Bip",
      "sellableInApp": false,
      "slug": "sekret-bip",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Founder picks renewal $9/$14/$19 (lane recommends $14) and rules the direct-Stripe paywall question. No renewal price may publish before that pick.",
      "name": "PromptOS",
      "pricing": [
        {
          "amountUsd": 1,
          "offer": "PromptOS, first month",
          "period": "first-month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": null,
          "offer": "PromptOS renewal",
          "optionsUsd": [
            9,
            14,
            19
          ],
          "period": "month",
          "tag": "UNDECIDED"
        }
      ],
      "repository": "jussray/promptos",
      "sellableInApp": false,
      "slug": "promptos",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Begins with a book. No duplicate billing; durable jobs + paid-path witness before charging.",
      "name": "StoryEngine",
      "pricing": [
        {
          "amountUsd": 14,
          "offer": "Starter renewal after $1 first month",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        },
        {
          "amountUsd": 29,
          "offer": "Per-book alternative",
          "period": "one-time",
          "tag": "SUGGESTED-NEW"
        },
        {
          "amountUsd": 39,
          "offer": "Studio",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/StoryEngine",
      "sellableInApp": false,
      "slug": "storyengine",
      "status": "launch-verified",
      "visibility": "public"
    },
    {
      "gate": "Front-door deploy + booking witness before selling.",
      "name": "SOL",
      "pricing": [
        {
          "amountUsd": 14,
          "offer": "SOL renewal after $1 first month",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/solcontinuity",
      "sellableInApp": false,
      "slug": "solcontinuity",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "UNAPPROVED tiers never sellable. Founder approves $29/$99, or $19/$49, or holds. Held PR stays held.",
      "name": "THINK-TANK",
      "pricing": [
        {
          "amountUsd": [
            29,
            99
          ],
          "offer": "Thinker / Builder tiers found in repo",
          "period": "month",
          "tag": "UNAPPROVED"
        },
        {
          "amountUsd": [
            19,
            49
          ],
          "offer": "Lane alternative core / pro",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/THINK-TANK",
      "sellableInApp": false,
      "slug": "think-tank",
      "status": "held",
      "visibility": "public"
    },
    {
      "gate": "Three different Sync games, never editions. Paid entitlement enforced before charging.",
      "name": "Sync Party",
      "pricing": [
        {
          "amountUsd": 0,
          "offer": "Free play",
          "period": "free",
          "tag": "SUGGESTED-NEW"
        },
        {
          "amountUsd": 2.99,
          "offer": "Party Host pack",
          "period": "one-time",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/sync-party-game",
      "sellableInApp": false,
      "slug": "sync-party",
      "status": "launch-verified",
      "visibility": "public"
    },
    {
      "gate": "Surface public-ness confirmed before selling.",
      "name": "Chat-Sync",
      "pricing": [
        {
          "amountUsd": 2.99,
          "offer": "Premium pack",
          "period": "one-time",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/Chat-Sync",
      "sellableInApp": false,
      "slug": "chat-sync",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Surface public-ness confirmed before selling.",
      "name": "Loveable-Sync",
      "pricing": [
        {
          "amountUsd": 2.99,
          "offer": "Premium pack",
          "period": "one-time",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/Loveable-Sync",
      "sellableInApp": false,
      "slug": "loveable-sync",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Store never armed by this feed. Vendor re-stamp, catalog, guest checkout, and founder arming word required.",
      "name": "Juss Beautiful Hair",
      "pricing": [
        {
          "amountUsd": null,
          "offer": "Hair, site prices govern",
          "period": "per-product",
          "tag": "EXISTING-CANON"
        }
      ],
      "repository": "jussray/jussbeautifulhair-site",
      "sellableInApp": false,
      "slug": "juss-beautiful-hair",
      "status": "store-not-armed",
      "visibility": "public"
    },
    {
      "gate": "Enrollment CLOSED until merchant verification + live prices + real-path proof. Canon prices are not an open door.",
      "name": "Juss Protect Me",
      "pricing": [
        {
          "amountUsd": 4.99,
          "offer": "Everyday One",
          "period": "month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 19,
          "offer": "Everyday Two",
          "period": "month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 9.99,
          "offer": "Business One",
          "period": "month",
          "tag": "EXISTING-CANON"
        },
        {
          "amountUsd": 29,
          "offer": "Business Two",
          "period": "month",
          "tag": "EXISTING-CANON"
        }
      ],
      "repository": "jussray/juss-protect-me",
      "sellableInApp": false,
      "slug": "juss-protect-me",
      "status": "enrollment-closed",
      "visibility": "public"
    },
    {
      "gate": "IN DEVELOPMENT - NOT FOR SALE. Upload a paper, plain-words explanation, next steps. Education, not legal advice.",
      "name": "Truth Weaver",
      "pricing": [
        {
          "amountUsd": [
            10,
            29,
            49
          ],
          "offer": "Notice Snapshot / Deep Dive / Premium reports",
          "period": "one-time",
          "tag": "NOT-FOR-SALE"
        }
      ],
      "repository": "jussray/truth-weaver",
      "sellableInApp": false,
      "slug": "truth-weaver",
      "status": "in-development-not-for-sale",
      "visibility": "public"
    },
    {
      "gate": "One-sentence product truth approved + delivery witnessed before selling.",
      "name": "Truth Compass",
      "pricing": [
        {
          "amountUsd": 9,
          "offer": "Deep check",
          "period": "one-time",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/truth-compass",
      "sellableInApp": false,
      "slug": "truth-compass",
      "status": "in-development",
      "visibility": "public"
    },
    {
      "gate": "Private welcome/call surface. No public signup, no live pricing, no chatbot enabled. Founder approves any public door and price first.",
      "name": "Talk2Me (Nia)",
      "pricing": [
        {
          "amountUsd": 9,
          "offer": "Talk2Me renewal after $1 first month",
          "period": "month",
          "tag": "SUGGESTED-NEW"
        }
      ],
      "repository": "jussray/Talk2Me",
      "sellableInApp": false,
      "slug": "talk2me",
      "status": "private-in-development",
      "visibility": "private"
    },
    {
      "gate": "Fail-closed until approved plans + webhook/entitlement/refund witness per product. Merchant isolation preserved.",
      "name": "JussPay",
      "pricing": [
        {
          "amountUsd": null,
          "offer": "Internal payment OS, no public price",
          "period": "none",
          "tag": "EXISTING-CANON"
        }
      ],
      "repository": "jussray/JussPay",
      "sellableInApp": false,
      "slug": "jusspay",
      "status": "internal-rail",
      "visibility": "founder"
    }
  ],
  "schema": "juss/portfolio-projects-pricing@v1",
  "servicesSpine": {
    "door": "Manual reviewed inquiry only (founder@jussco.company / DM). Scope confirmed in writing first; nothing is booked or charged by a form. Lead-form collection is not yet witnessed.",
    "offers": [
      {
        "amountUsd": 49,
        "offer": "Quick Audit",
        "period": "one-time",
        "tag": "EXISTING-CANON"
      },
      {
        "amountUsd": 149,
        "offer": "Fix Sprint",
        "period": "one-time",
        "tag": "EXISTING-CANON"
      },
      {
        "amountUsd": 399,
        "offer": "Build Sprint",
        "period": "one-time",
        "tag": "EXISTING-CANON"
      }
    ],
    "sellableInApp": false,
    "sellableManual": true
  },
  "surface": "chief-ai-machine",
  "view": {
    "founder": "full feed incl. gates and suggested/unapproved labels",
    "public": "only visibility=public projects, canon prices only, no gates/internal status",
    "auth": "Chief parity sign-in/create-account flow; founder view never reaches public users"
  }
};

export function publicProjects(feed = PORTFOLIO_PROJECTS_PRICING) {
  return feed.projects.filter((p) => p.visibility === 'public');
}

export function canonPrices(project) {
  return project.pricing.filter((p) => p.tag === 'EXISTING-CANON');
}
