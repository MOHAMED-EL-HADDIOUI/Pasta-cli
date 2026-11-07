import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type Theme } from "../hooks/useTheme";

const OPTIONS: { value: Theme; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "system", label: "System", Icon: Monitor },
  { value: "dark", label: "Dark", Icon: Moon },
];

/**
 * A three-way theme switch. The old button could only ever flip between two
 * states, so "follow the system" — a mode the theme itself supported — was
 * unreachable.
 */
export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Colour theme"
      className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--line)] bg-[var(--surface-2)] p-0.5"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            onClick={() => setTheme(value)}
            aria-pressed={active}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            className={`flex size-8 items-center justify-center rounded-[var(--radius-xs)] transition-colors duration-[var(--motion-fast)] ease-[var(--ease)] cursor-pointer ${
              active
                ? "bg-[var(--surface-1)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]"
                : "text-[var(--ink-subtle)] hover:text-[var(--ink-strong)]"
            }`}
          >
            <Icon className="size-4" />
          </button>
        );
      })}
    </div>
  );
}
