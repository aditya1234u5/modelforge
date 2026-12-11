# ModelForge → TanStack Start Migration Guide

## Overview

This guide documents the migration from the current **Express + Vite** architecture to **TanStack Start** (full-stack React framework), following CADAM's architecture.

## Current Architecture (Express + Vite)

```
┌─────────────────────────────────────────────────────────────┐
│                    ModelForge (Current)                       │
├─────────────────────────────────────────────────────────────┤
│  Frontend (Vite + React 19)          │  Backend (Express)   │
│  ──────────────────────────          │  ─────────────────   │
│  • App.tsx (single-page app)         │  • server/index.ts   │
│  • Components in src/components/     │  • server/routes/    │
│  • Hooks in src/hooks/               │  • server/lib/       │
│  • Vite dev server (port 5180)       │  • Express API (8787)│
│  • Proxy /api → Express              │                      │
└─────────────────────────────────────────────────────────────┘
```

## Target Architecture (TanStack Start)

```
┌─────────────────────────────────────────────────────────────┐
│                   ModelForge (TanStack Start)                 │
├─────────────────────────────────────────────────────────────┤
│  Full-Stack React (TanStack Start + React 19)                │
│  ──────────────────────────────────────────                  │
│  • src/routes/           (file-based routing)                │
│  │  ├── __root.tsx       (layout + providers)                │
│  │  ├── index.tsx        (home page)                         │
│  │  ├── api.*            (API routes)                        │
│  │  │  ├── ai.ts         (POST /api/ai/generate)             │
│  │  │  ├── gencad.ts     (POST /api/ai/gencad/generate)      │
│  │  │  ├── projects.ts   (CRUD /api/projects)                │
│  │  │  └── health.ts     (GET /api/health)                   │
│  │  ├── workspace.tsx    (main workspace page)              │
│  │  ├── settings.tsx     (settings page)                    │
│  │  └── projects.tsx     (projects management)              │
│  • src/components/       (shared UI components)              │
│  • src/hooks/            (React hooks)                       │
│  • src/lib/              (shared utilities)                  │
│  • Server functions      (type-safe server calls)            │
└─────────────────────────────────────────────────────────────┘
```

## Migration Steps

### Phase 1: Project Setup (Week 1)

#### 1.1 Initialize TanStack Start Project

```bash
# In a new directory or migrate in-place
npx create-tanstack-start@latest modelforge-tanstack \
  --template=react-router \
  --add-ons=tailwind,supabase,react-query

cd modelforge-tanstack
npm install
```

#### 1.2 Install Additional Dependencies

```bash
# Core
npm install @radix-ui/react-accordion @radix-ui/react-alert-dialog \
  @radix-ui/react-aspect-ratio @radix-ui/react-avatar \
  @radix-ui/react-checkbox @radix-ui/react-collapsible \
  @radix-ui/react-context-menu @radix-ui/react-hover-card \
  @radix-ui/react-menubar @radix-ui/react-navigation-menu \
  @radix-ui/react-popover @radix-ui/react-progress \
  @radix-ui/react-radio-group @radix-ui/react-scroll-area \
  @radix-ui/react-select @radix-ui/react-separator \
  @radix-ui/react-tabs @radix-ui/react-toast \
  @radix-ui/react-toggle @radix-ui/react-toggle-group

# 3D & CAD
npm install @react-three/fiber @react-three/drei three @types/three
npm install @lofcz/openscad-wasm

# Supabase
npm install @supabase/supabase-js

# Utils
npm install clsx tailwind-merge class-variance-authority lucide-react
npm install date-fns zod @hookform/resolvers react-hook-form

# Dev
npm install -D @types/node @types/express @types/compression
npm install -D tailwindcss postcss autoprefixer
npm install -D vite-tsconfig-paths
```

#### 1.3 Configure Tailwind CSS

```bash
# tailwind.config.js
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'monospace'],
      },
      keyframes: {
        'accordion-down': { from: { height: '0' }, to: { height: 'var(--radix-accordion-content-height)' } },
        'accordion-up': { from: { height: 'var(--radix-accordion-content-height)' }, to: { height: '0' } },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
```

### Phase 2: Core Migration (Week 2-3)

#### 2.1 File Structure Migration

```
src/
├── routes/
│   ├── __root.tsx          # Root layout with providers
│   ├── index.tsx           # Landing page (redirect to workspace)
│   ├── workspace.tsx       # Main workspace (was App.tsx)
│   ├── settings.tsx        # Settings page
│   ├── projects.tsx        # Projects management
│   ├── api/
│   │   ├── ai.ts           # POST /api/ai/generate
│   │   ├── gencad.ts       # POST /api/ai/gencad/generate
│   │   ├── projects.ts     # CRUD /api/projects
│   │   └── health.ts       # GET /api/health
├── components/
│   ├── ui/                 # shadcn/ui components
│   ├── layout/             # Sidebar, Topbar, StatusBar
│   ├── panels/             # PromptDock, RightPanel, etc.
│   ├── viewport/           # Viewer, ViewportPanel
│   ├── panels/             # ParameterPanel, CodePanel
│   ├── projects/           # ProjectsDialog, TemplatesDialog
│   ├── settings/           # SettingsDialog
│   ├── auth/               # AuthDialog
│   └── image/              # ImageToCadDialog
├── hooks/
│   ├── useCadCompiler.ts
│   ├── useProjectList.ts
│   └── useAuth.ts
├── lib/
│   ├── api.ts              # Server function calls
│   ├── auth.ts             # Auth utilities
│   ├── parameters.ts       # Parameter extraction
│   ├── libraries.ts        # OpenSCAD libraries
│   ├── download.ts         # File downloads
│   ├── thumbnail.ts        # Thumbnail capture
│   ├── promptLibrary.ts    # NEW: CADAM-inspired prompts
│   └── utils.ts
├── hooks/
│   ├── useCadCompiler.ts
│   ├── useProjectList.ts
│   └── useAuth.ts
├── workers/
│   └── openscad.worker.ts
├── types.ts
└── styles.css
```

#### 2.2 Root Layout (`src/routes/__root.tsx`)

```tsx
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { Providers } from './providers';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ToastProvider } from '@/components/ui/toast';
import '@/styles.css';

export default function RootLayout() {
  return (
    <html lang="en" className="h-full">
      <head>
        <Meta />
        <Links />
      </head>
      <body className="h-full bg-background text-foreground antialiased">
        <Providers>
          <TooltipProvider delayDuration={280}>
            <ToastProvider>
              <Outlet />
            </ToastProvider>
          </TooltipProvider>
        </Providers>
        <ScrollRestoration />
        <Scripts />
        <TanStackRouterDevtools />
      </body>
    </html>
  );
}
```

#### 2.3 Providers (`src/routes/providers.tsx`)

```tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SupabaseProvider } from '@/lib/supabase';
import { AuthProvider } from '@/lib/auth';
import { useState } from 'react';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes
        retry: 1,
      },
    },
  }));

  return (
    <QueryClientProvider client={queryClient}>
      <SupabaseProvider>
        <AuthProvider>
          {children}
        </AuthProvider>
      </SupabaseProvider>
    </QueryClientProvider>
  );
}
```

#### 2.4 Workspace Route (`src/routes/workspace.tsx`)

```tsx
import { createFileRoute } from '@tanstack/react-router';
import { Workspace } from '@/components/Workspace';

export const Route = createFileRoute('/workspace')({
  component: Workspace,
});
```

#### 2.4 API Routes (`src/routes/api/ai.ts`)

```tsx
import { createServerFileRoute } from '@tanstack/react-router';
import { generateFromPrompt, generateFromImage } from '@/server/ai';
import { generateFromImage as generateFromImageGencad } from '@/server/gencad';
import { authenticate } from '@/server/auth';
import { HttpError } from '@/server/http';

export const ServerRoute = createServerFileRoute('/api/ai/generate')({
  methods: {
    POST: async ({ request, context }) => {
      const auth = await authenticate(request);
      const body = await request.json();
      
      const prompt = body.prompt;
      const currentCode = body.currentCode;
      
      const result = await generateFromPrompt(prompt, currentCode);
      return Response.json(result);
    },
  },
});

export const ServerRoute = createServerFileRoute('/api/ai/analyze-image')({
  methods: {
    POST: async ({ request, context }) => {
      const auth = await authenticate(request);
      const body = await request.json();
      
      if (!isValidImageDataUrl(body.imageDataUrl)) {
        throw new HttpError('Invalid image', 400, 'invalid_image');
      }
      
      const result = await generateFromImage(body.imageDataUrl, body.prompt || '');
      return Response.json(result);
    },
  },
});
```

### Phase 3: Server Functions (Week 3-4)

#### 3.1 Client-Side API (`src/lib/api.ts`)

```tsx
import { createServerFn } from '@tanstack/react-start';

export const generateModel = createServerFn({ method: 'POST' })
  .validator((data: { prompt: string; currentCode?: string }) => data)
  .handler(async ({ data }) => {
    const response = await fetch('/api/ai/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Generation failed');
    return response.json();
  });

export const generateFromImage = createServerFn({ method: 'POST' })
  .validator((data: { imageDataUrl: string; prompt?: string }) => data)
  .handler(async ({ data }) => {
    const response = await fetch('/api/ai/analyze-image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Image analysis failed');
    return response.json();
  });

export const generateFromGencad = createServerFn({ method: 'POST' })
  .validator((data: { imageDataUrl: string; numSamples?: number }) => data)
  .handler(async ({ data }) => {
    const response = await fetch('/api/ai/gencad/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('GenCAD generation failed');
    return response.json();
  });

export const getProjects = createServerFn({ method: 'GET' })
  .handler(async () => {
    const response = await fetch('/api/projects');
    if (!response.ok) throw new Error('Failed to fetch projects');
    return response.json();
  });

export const createProject = createServerFn({ method: 'POST' })
  .validator((data: { name: string; prompt: string; code: string }) => data)
  .handler(async ({ data }) => {
    const response = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error('Failed to create project');
    return response.json();
  });
```

#### 3.2 Using Server Functions in Components

```tsx
// In PromptDock.tsx
import { generateModel, generateFromImage } from '@/lib/api';

const handleGenerate = async () => {
  setGenerating(true);
  try {
    const result = await generateModel({ 
      prompt: prompt.trim(), 
      currentCode: code.trim() || undefined 
    });
    applyGenerated(result);
  } catch (error) {
    setError(error.message);
  } finally {
    setGenerating(false);
  }
};
```

### Phase 4: Component Migration (Week 4-5)

#### 4.1 Update Imports

```tsx
// Before (Express + Vite)
import { useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';

// After (TanStack Start)
import { useNavigate } from '@tanstack/react-router';
import { generateModel, generateFromImage } from '@/lib/api';
```

#### 4.2 Update Workspace Component

```tsx
// src/components/Workspace.tsx
import { createFileRoute } from '@tanstack/react-router';
import { useNavigate } from '@tanstack/react-router';
import { generateModel, generateFromImage, getProjects } from '@/lib/api';

export function Workspace() {
  const navigate = useNavigate();
  
  const handleGenerate = async () => {
    const result = await generateModel({ 
      prompt: prompt.trim(), 
      currentCode: code.trim() || undefined 
    });
    applyGenerated(result);
  };
  
  // ... rest of component
}
```

### Phase 5: Configuration & Deployment (Week 5-6)

#### 5.1 Vite Config (`vite.config.ts`)

```tsx
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    tanstackRouter({ 
      target: 'react',
      autoCodeSplitting: true,
    }),
    react(),
    tsconfigPaths(),
    tailwindcss(),
  ],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'esnext',
  },
});
```

#### 5.2 Package.json Scripts

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "start": "vite preview",
    "typecheck": "tsc -b --noEmit",
    "lint": "eslint .",
    "db:push": "supabase db push",
    "db:studio": "supabase studio"
  }
}
```

### Phase 6: Testing & Validation

#### 6.1 Checklist

- [ ] All routes accessible
- [ ] API endpoints return correct responses
- [ ] Authentication works (Supabase)
- [ ] Projects CRUD works
- [ ] Text-to-CAD generation works
- [ ] Image-to-CAD (LLM) works
- [ ] GenCAD image-to-CAD works
- [ ] Parameter sliders update in real-time
- [ ] Export (STL, DXF, SCAD, OFF) works
- [ ] Project save/load works
- [ ] Theme switching works
- [ ] Mobile responsive layout works

#### 6.2 Performance Targets

- [ ] Initial load < 2s
- [ ] Route transitions < 100ms
- [ ] API calls typed end-to-end
- [ ] Bundle size < 500KB gzipped

## Migration Benefits

| Aspect | Current (Express) | TanStack Start |
|--------|------------------|----------------|
| **Type Safety** | Partial (separate types) | **Full-stack end-to-end** |
| **Routing** | Manual (react-router) | **File-based, type-safe** |
| **Data Fetching** | Manual (fetch) | **Server functions, React Query** |
| **Code Splitting** | Manual | **Automatic** |
| **SSR/SSG** | Not supported | **Supported** |
| **Dev Experience** | Good | **Excellent (TanStack Router DevTools)** |

## Rollback Plan

If issues arise:
1. Keep `main` branch on current Express architecture
2. Develop on `tanstack-migration` branch
3. Deploy to staging for testing
4. Merge to `main` only after full validation

## Resources

- [TanStack Start Docs](https://tanstack.com/start)
- [TanStack Router](https://tanstack.com/router)
- [TanStack Query](https://tanstack.com/query)
- [CADAM Reference](https://github.com/Adam-CAD/CADAM)
- [shadcn/ui](https://ui.shadcn.com)