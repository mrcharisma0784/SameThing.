# SameThing.

A quieter social space for the thoughts, feelings, and habits that make us feel less alone. Share a thought anonymously or under your profile, let others vote **Same** or **Nah**, and see how many people relate.

## Tech Stack

- **Framework:** React 19, TanStack Start, TanStack Router, TanStack Query
- **Styling:** Tailwind CSS v4, Radix UI, Lucide Icons
- **Backend & Auth:** Supabase (`@supabase/supabase-js`, SQL migrations & Edge Functions)
- **Build & Runtime:** Vite 7, Nitro, TypeScript 5

## Getting Started

### Prerequisites

- Node.js 20+ and `pnpm`

### Installation

```bash
pnpm install
```

### Environment Variables

Create a `.env` file in the project root with your Supabase credentials:

```env
SUPABASE_URL=your_supabase_url
SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
ADMIN_SESSION_SECRET=your_admin_session_secret
```

Optional integrations (email, analytics, cron, research API):

```env
VITE_SITE_URL=https://your-domain.com
RESEND_API_KEY=your_resend_api_key
CRON_SECRET=your_cron_secret
```

### Development & Build

```bash
# Start development server
pnpm dev

# Build for production
pnpm build

# Preview production build
pnpm preview

# Run linter
pnpm lint
```

## Project Structure

```text
├── public/          # Static assets, PWA manifests, and brand icons
├── src/
│   ├── components/  # UI components and shared layouts
│   ├── hooks/       # Custom React hooks
│   ├── integrations/# Supabase client and integrations
│   ├── lib/         # Utilities, themes, and server helpers
│   └── routes/      # Application pages and v1 API endpoints
└── supabase/        # Database migrations and Edge Functions
```
