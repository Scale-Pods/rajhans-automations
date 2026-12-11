"use client";

import { Eye, EyeOff } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useRef, useState } from "react";
import { signIn } from "./actions";

export type DemoLogins = { password: string; accounts: { email: string; label: string }[] };

export function LoginForm({ demo }: { demo: DemoLogins | null }) {
  const [state, action, pending] = useActionState(signIn, { error: "", email: "" });
  const [email, setEmail] = useState(state.email);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const submit = useRef<HTMLButtonElement>(null);

  const choose = (account: string) => {
    if (!demo) return;
    setEmail(account);
    setPassword(demo.password);
    submit.current?.focus({ preventScroll: true });
  };

  return (
    <form action={action} className="space-y-4">
      <NextField />
      {demo && (
        <fieldset>
          <legend className="label">Choose a login</legend>
          <div className="grid grid-cols-2 gap-2">
            {demo.accounts.map((a) => (
              <button
                key={a.email}
                type="button"
                aria-pressed={email === a.email}
                onClick={() => choose(a.email)}
                className={`min-w-0 rounded-md border px-3 py-2 text-left ${email === a.email ? "border-brand bg-brand-soft shadow-[inset_0_0_0_1px_var(--color-brand)]" : "border-line-strong bg-white hover:bg-canvas"}`}
              >
                <span className="block text-[13px] font-bold leading-tight text-ink">{a.label}</span>
                <span className="block truncate text-[11.5px] text-muted">{a.email.split("@")[0]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      <div>
        <label className="label" htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" className="input !h-11" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label className="label" htmlFor="password">Password</label>
        <div className="relative">
          <input id="password" name="password" type={show ? "text" : "password"} className="input !h-11 !pr-11" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-2 text-muted hover:bg-canvas">
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
      </div>
      {state.error && <p role="alert" className="rounded bg-bad-soft px-3 py-2 text-[13px] font-semibold text-bad">{state.error}</p>}
      <button ref={submit} type="submit" className="btn btn-primary !h-11 w-full" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

// Reading the URL is isolated so the rest of the form prerenders.
function NextValue() {
  return <input type="hidden" name="next" value={useSearchParams().get("next") ?? ""} />;
}
function NextField() {
  return (
    <Suspense fallback={null}>
      <NextValue />
    </Suspense>
  );
}
