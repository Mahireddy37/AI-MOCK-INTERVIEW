import type { DiffToken } from "@/types/analysis";

export default function DiffText({ tokens }: { tokens: DiffToken[] }) {
  return (
    <p className="text-sm leading-relaxed">
      {tokens.map((t, i) => {
        if (t.op === "equal") return <span key={i}>{t.text}</span>;
        if (t.op === "delete")
          return (
            <span key={i} className="bg-red-100 text-red-700 line-through decoration-red-400">
              {t.text}
            </span>
          );
        return (
          <span key={i} className="bg-emerald-100 text-emerald-800">
            {t.text}
          </span>
        );
      })}
    </p>
  );
}
