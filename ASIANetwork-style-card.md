# ASIANetwork Design System & Style Card
**Version:** 1.0.0  
**Source Inspiration:** asianetwork.org  
**Target Audience:** Human Developers & AI Coding Agents  
**Last Updated:** 2026-12-22  

---

## 1. Design Philosophy
- **Tone:** Scholarly, welcoming, globally minded, and authoritative.
- **Visual Language:** Clean, accessible, and content-first. Generous whitespace reflects the rigor of the liberal arts, while warm accent colors nod to diverse Asian cultural aesthetics.
- **Imagery:** Authentic, high-quality photography featuring diverse students, faculty, and academic engagement. Avoid clichés; prioritize genuine community and scholarship.

---

## 2. Color Palette
| Token Name | HEX | RGB | HSL | Tailwind Equivalent | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `color.primary` | `#1E3A5F` | `30, 58, 95` | `214, 52%, 25%` | `blue-900` | Headers, primary branding, footer backgrounds |
| `color.accent` | `#C84B31` | `200, 75, 49` | `10, 61%, 49%` | `orange-700` | CTAs, active states, highlights, links on hover |
| `color.accent.hover`| `#A83C26` | `168, 60, 38` | `10, 63%, 40%` | `orange-800` | Button hover states |
| `color.secondary` | `#B89B5E` | `184, 155, 94` | `41, 42%, 55%` | `yellow-700` | Subtle borders, icons, secondary highlights |
| `color.bg` | `#FAFAF9` | `250, 250, 249`| `60, 9%, 98%` | `stone-50` | Main page background |
| `color.surface` | `#FFFFFF` | `255, 255, 255`| `0, 0%, 100%` | `white` | Cards, modals, navigation bars |
| `color.text.primary`| `#1C1917` | `28, 25, 23` | `20, 10%, 10%` | `stone-900` | Main body text, headings |
| `color.text.muted` | `#57534E` | `87, 83, 78` | `20, 5%, 32%` | `stone-600` | Subtitles, metadata, secondary text |

---

## 3. Typography
- **Heading Font:** `Merriweather`, Georgia, serif
- **Body Font:** `Inter`, system-ui, -apple-system, sans-serif

| Element | Font Family | Size (rem/px) | Weight | Line Height | Letter Spacing |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `type.h1` | Heading | `3rem` / 48px | 700 | 1.2 | `-0.02em` |
| `type.h2` | Heading | `2.25rem` / 36px| 700 | 1.3 | `-0.01em` |
| `type.h3` | Heading | `1.5rem` / 24px | 600 | 1.4 | `0` |
| `type.body` | Body | `1rem` / 16px | 400 | 1.6 | `0` |
| `type.small` | Body | `0.875rem` / 14px| 400 | 1.5 | `0.01em` |
| `type.button` | Body | `0.95rem` / 15px| 600 | 1.0 | `0.02em` |

---

## 4. Spacing, Layout & Effects
- **Grid:** 12-column responsive grid, `1200px` max-width container, `24px` gutters.
- **Border Radius:** `6px` (buttons/inputs), `8px` (cards/containers).
- **Shadows:** 
  - `shadow.sm`: `0 1px 3px rgba(0, 0, 0, 0.05)`
  - `shadow.md`: `0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03)`
- **Transitions:** `all 0.2s ease-in-out`

---

## 5. Component Specifications

### Buttons
- **Primary:** `bg-[#C84B31] text-white rounded-[6px] px-6 py-3 font-semibold text-[0.95rem] transition-all duration-200 hover:bg-[#A83C26] hover:-translate-y-0.5`
- **Secondary:** `bg-transparent text-[#1E3A5F] border-2 border-[#1E3A5F] rounded-[6px] px-6 py-3 font-semibold text-[0.95rem] transition-all duration-200 hover:bg-[#E8EDF2]`

### Cards
- **Base Card:** `bg-white rounded-[8px] shadow-md p-6 border-t-4 border-[#B89B5E]` (Use `border-t-4` optionally for featured items).

### Links
- **Base:** `text-[#1E3A5F] no-underline transition-colors duration-200`
- **Hover:** `text-[#C84B31] underline underline-offset-4`

---

## 6. CSS Variables (Ready to Paste)
```css
:root {
  /* Colors */
  --color-primary: #1E3A5F;
  --color-accent: #C84B31;
  --color-accent-hover: #A83C26;
  --color-secondary: #B89B5E;
  --color-bg: #FAFAF9;
  --color-surface: #FFFFFF;
  --color-text-primary: #1C1917;
  --color-text-muted: #57534E;

  /* Typography */
  --font-heading: 'Merriweather', Georgia, serif;
  --font-body: 'Inter', system-ui, -apple-system, sans-serif;
  
  /* Spacing */
  --space-xs: 0.5rem;   /* 8px */
  --space-sm: 1rem;     /* 16px */
  --space-md: 1.5rem;   /* 24px */
  --space-lg: 2rem;     /* 32px */
  --space-xl: 3rem;     /* 48px */
  --space-2xl: 4rem;    /* 64px */

  /* Effects */
  --radius-sm: 4px;
  --radius-md: 8px;
  --radius-button: 6px;
  --shadow-sm: 0 1px 3px rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);
  --transition-base: all 0.2s ease-in-out;
}

body {
  background-color: var(--color-bg);
  color: var(--color-text-primary);
  font-family: var(--font-body);
  line-height: 1.6;
}

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-heading);
  color: var(--color-primary);
  line-height: 1.3;
  margin-bottom: var(--space-sm);
}