import { PASSWORD_RULES } from "@/lib/password";

export default function PasswordRules({
  password,
  onPaper = false,
}: {
  password: string;
  onPaper?: boolean;
}) {
  return (
    <ul className="mt-2 space-y-1 text-sm" aria-label="Password requirements">
      {PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        const okColor = onPaper ? "text-[#1b6e3c]" : "text-green-400";
        const idleColor = onPaper ? "text-ink/60" : "text-gray-400";

        return (
          <li key={rule.id} className={ok ? okColor : idleColor}>
            <span aria-hidden="true">{ok ? "✓" : "✗"}</span>{" "}
            <span className="sr-only">{ok ? "Met: " : "Not met: "}</span>
            {rule.label}
          </li>
        );
      })}
    </ul>
  );
}
