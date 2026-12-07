import type { ReactNode } from "react";

export function Section({
  index,
  title,
  hint,
  children,
  className,
}: {
  index?: string;
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel${className ? ` ${className}` : ""}`}>
      <div className="panel-head">
        <div className="panel-title">
          {index ? <span className="panel-index">{index}</span> : null}
          <h2>{title}</h2>
        </div>
        {hint ? <span className="panel-hint">{hint}</span> : null}
      </div>
      {children}
    </section>
  );
}
