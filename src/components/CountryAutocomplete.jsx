import { useEffect, useMemo, useRef, useState } from "react";
import { normalizeName } from "../names";

export default function CountryAutocomplete({ options, value, onChange, onPick, disabled = false, placeholder = "Guess the country…" }) {
  // The list shows whenever there are matches, unless the player closed it
  // (Escape, clicking elsewhere, picking a name). Typing opens it again.
  const [closed, setClosed] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef(null);

  const filtered = useMemo(() => {
    // options are { label, terms }: match the start of any name first, then the start
    // of any word in it ("korea" finds North and South Korea), then anywhere in it
    // ("stan" finds Afghanistan, Pakistan...).
    const q = normalizeName(value);
    if (!q) return [];
    const startsWith = (o) => o.terms.some((t) => t.startsWith(q));
    const wordStartsWith = (o) => o.terms.some((t) => t.split(" ").some((w) => w.startsWith(q)));
    const first = options.filter(startsWith);
    const second = options.filter((o) => !startsWith(o) && wordStartsWith(o));
    // Anywhere in the name, e.g. "stan" finds Afghanistan, Pakistan...
    const third = options.filter(
      (o) => !startsWith(o) && !wordStartsWith(o) && o.terms.some((t) => t.includes(q))
    );
    return [...first, ...second, ...third].map((o) => o.label).slice(0, 10);
  }, [options, value]);

  const open = !closed && filtered.length > 0;
  const setOpen = (isOpen) => setClosed(!isOpen);

  useEffect(() => {
    const onDocClick = (e) => {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const pick = (name) => {
    onPick(name);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open || filtered.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, filtered.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (activeIndex >= 0) {
        e.preventDefault();
        pick(filtered[activeIndex]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} style={{ position: "relative", flex: 1 }}>
      <input
        value={value}
        disabled={disabled}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        placeholder={placeholder}
        style={{ padding: 10, width: "100%", borderRadius: 8, border: "1px solid #8886", boxSizing: "border-box" }}
        autoComplete="off"
      />

      {open && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            right: 0,
            // System colours follow light/dark mode, so the text is always readable
            background: "Canvas",
            color: "CanvasText",
            border: "1px solid #8886",
            borderRadius: 10,
            overflow: "hidden",
            boxShadow: "0 6px 18px rgba(0,0,0,0.08)",
            zIndex: 10,
          }}
        >
          {filtered.map((name, idx) => (
            <div
              key={name}
              onMouseDown={() => pick(name)} // mousedown so it selects before blur
              style={{
                padding: "10px 12px",
                cursor: "pointer",
                background: idx === activeIndex ? "#8883" : "transparent",
              }}
            >
              {name}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}