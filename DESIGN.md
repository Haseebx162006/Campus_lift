---
name: CampusLift
description: Examify paper-and-ink notebook palette design system applied to CampusLift @cuilahore.edu.pk carpooling
colors:
  paper-bg: "#ffffff"
  paper-elevated: "#f2f7fc"
  grid-line: "#e3eff9"
  ink-navy: "#172a46"
  ink-secondary: "#3c5072"
  ink-muted: "#5a6a84"
  hairline: "#d6e8f5"
  hairline-strong: "#b3cbe2"
  highlighter-yellow: "#f7e64a"
  margin-crimson: "#e04f5f"
  info-blue: "#2563a8"
  ok-green: "#1d7a46"
  dark-band: "#0f1a2b"
  dark-surface: "#15233a"
typography:
  display:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "5.4rem"
    fontWeight: 700
    lineHeight: 0.95
    letterSpacing: "-0.025em"
  heading:
    fontFamily: "Red Hat Text, system-ui, sans-serif"
    fontSize: "3.5rem"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Tuffy, system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
rounded:
  card: "16px"
  button: "12px"
  pill: "9999px"
spacing:
  sm: "12px"
  md: "24px"
  lg: "40px"
  section: "96px"
components:
  button-primary:
    backgroundColor: "{colors.ink-navy}"
    textColor: "{colors.paper-bg}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "44px"
  button-highlight:
    backgroundColor: "{colors.highlighter-yellow}"
    textColor: "{colors.ink-navy}"
    rounded: "{rounded.button}"
    padding: "0 16px"
    height: "40px"
---

## Overview

CampusLift uses the crisp graph-paper and ink palette from Examify (`examguard-28zl.onrender.com`): white `#ffffff` ground ruled by `#e3eff9` (`24px` notebook grid) and `#e04f5f` vertical margin detail, saturated `#172a46` primary slate-navy ink, `#f7e64a` bright highlighter accents (`hl-mark` underlines, primary yellow CTAs, and cursor-follower word pills), `#1d7a46` / `#e1f3e8` verified badges, and dark `#0f1a2b` contrast sections.

## Colors

- **Paper & Grid (`#ffffff`, `#f2f7fc`, `#e3eff9` grid, `#d6e8f5` borders, `#e04f5f` margin line):** Open light paper surface and crisp inset panels.
- **Primary Ink (`#172a46`, `#3c5072`, `#5a6a84`):** Headings, primary dark action pills, stippled architecture artwork, and body hierarchy.
- **Semantic Accents (`#f7e64a` highlight, `#2563a8` info, `#1d7a46` ok, `#9a5b06` warn, `#c2343f` danger):** Highlighter sweeps under key copy, verified `@cuilahore.edu.pk` domain chips, privacy reveal states, and 3D particle accents.

## Typography

- **Display (`Red Hat Text`, `700`) & Body (`Tuffy`, `400`/`700`):** Self-hosted in `frontend/public/fonts/`. The hero canopy headline implements `SplitText` (`splitType="chars"` + `hoverEffect="lift"`) paired with a cursor-follower word chip.

## Icons & Brand Mark

Uses `CampusLiftMark` (inspired directly by Examify's `#172a46` rounded frame + `#f7e64a` accent bar + `#e04f5f` route check) alongside `lucide-react` stroke icons (`Activity`, `Scale`, `Lock`, `BadgeCheck`, `ShieldCheck`, `ChartColumn`, `Clock`, `CalendarClock`, `Eye`, `EyeOff`, `CircleCheck`, `ArrowRight`, `ChevronDown`).
