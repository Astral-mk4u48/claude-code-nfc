# Design Specification: Claude Code NFC Control

## Visual Direction: Ceramic Tag & Copper Trace

A restrained industrial hardware utility inspired by Linear, Muji, and physical NTAG215 PVC tags. Surfaces stay quiet and flat so the NFC routine builder, byte-budget gauge, and generated automation script carry all visual weight.

## Color Palette (OKLCH Semantic Tokens)

| Token | Value | Role |
| --- | --- | --- |
| `--canvas` | `oklch(97.8% 0.004 240)` | Page background (cool matte ceramic off-white) |
| `--surface` | `oklch(99.6% 0.002 240)` | Elevated workspace panels and code editor canvas |
| `--surface-subtle` | `oklch(95.4% 0.005 240)` | Recessed tracks, inline tabs, keyboard keycaps |
| `--ink` | `oklch(19.5% 0.012 245)` | Primary text, headings, active controls |
| `--ink-muted` | `oklch(46.5% 0.010 245)` | Supporting labels, descriptions, metadata |
| `--rule` | `oklch(88.5% 0.006 240)` | Crisp 1px structural borders and dividers |
| `--accent` | `oklch(45.5% 0.115 245)` | Single primary accent (technical cobalt `#0F4C81`) for primary CTA, focus rings, and active selection |
| `--status-ok` | `oklch(47.0% 0.110 155)` | Valid NDEF capacity fit and confirmation states |
| `--status-warn` | `oklch(55.0% 0.130 70)` | Near-capacity warning (>80% of NTAG chip bytes) |
| `--status-err` | `oklch(48.0% 0.160 25)` | Byte overflow and validation errors |

Neutrals stay tinted slightly toward hue 240-245 with chroma <= 0.012 so borders and surfaces feel cohesive without visual noise. 85-90% of the viewport remains neutral.

## Typography

- **UI & Display**: `Plus Jakarta Sans` (400, 500, 600, 700). Display title at 20px-24px semibold with `-0.02em` tracking; hierarchy relies on weight and ink contrast rather than oversized headlines.
- **Code & Hardware Metadata**: `JetBrains Mono` (400, 500) strictly for generated scripts, NDEF hex dumps, URI payloads, byte counters, and shortcut keycaps.

## Layout Concept

Left-aligned, single-screen developer workbench above the fold (`min-h-[100svh]`). A compact 56px top bar houses the inline NFC coil mark, app name, three one-click starter presets, and the `?` keyboard shortcut dialog trigger. Below sits an asymmetric two-column split (44% Tag & Action Composer on the left, 56% Output & NDEF Inspector on the right) that stacks vertically down to 390px with zero horizontal overflow.

## Memorable Principle

The **NFC Tag Memory Bar** anchored directly above the generated code output visualizes exact NDEF Type 2 TLV byte allocation (TLV header, NDEF record header, URI prefix abbreviation code, payload bytes, terminator byte) against the selected NTAG213/215/216 hardware limit in real time.

## Micro-Details & Interaction Rules

- **Spacing Scale**: Strict 4/8px grid (`4, 8, 12, 16, 24, 32px`).
- **Concentric Corner Radii**: Outer panels `12px`, nested controls/inputs `8px`, inline badges/keycaps `4px`.
- **Icons**: `@tabler/icons-react` exclusively, uniform `stroke={1.5}`, used only to label functional actions.
- **Motion**: Crisp 150-220ms `ease-out` transitions tied strictly to user input (copy state flip, modal open/close, action reorder, invalid input shake). Full `prefers-reduced-motion` support.
- **Accessibility**: Minimum 40x40px tap targets, `whitespace-nowrap` on all buttons, high-contrast `:focus-visible` outline in `--accent`.
