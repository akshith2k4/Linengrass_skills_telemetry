export function SkillChips({ skills, max = 3 }: { skills: string[]; max?: number }) {
  if (!skills.length) return <span className="dim">–</span>;
  const shown = skills.slice(0, max);
  const extra = skills.length - shown.length;
  return (
    <span className="chips">
      {shown.map((skill) => (
        <span key={skill} className="chip">
          {skill}
        </span>
      ))}
      {extra > 0 ? <span className="chip chip-more">+{extra}</span> : null}
    </span>
  );
}
