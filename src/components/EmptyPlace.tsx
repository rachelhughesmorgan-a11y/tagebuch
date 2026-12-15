import Link from "next/link";

export default function EmptyPlace({
  title,
  line,
  hint,
  back = true,
}: {
  title: string;
  line: string;
  hint: string;
  back?: boolean;
}) {
  return (
    <div className="page paper" style={{ justifyContent: "center", alignItems: "center", textAlign: "center", gap: "0.6rem" }}>
      <h1 className="display" style={{ fontSize: "2.5rem" }}>
        {title}
      </h1>
      <p style={{ fontSize: "1rem", color: "var(--ink-soft)", margin: 0 }}>{line}</p>
      <p style={{ color: "var(--muted)", fontSize: "0.875rem", margin: "0 0 1.25rem" }}>{hint}</p>
      {back && (
        <Link href="/schreiben" className="btn primary">
          Heute schreiben
        </Link>
      )}
    </div>
  );
}
