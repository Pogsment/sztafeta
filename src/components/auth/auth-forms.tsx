"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/client/api-client";
import { useFormErrors } from "@/client/use-form-errors";
import { useHydrated } from "@/client/use-hydrated";
import { Button } from "@/components/ui/button";
import { FormError, TextField } from "@/components/ui/field";
import { safeNextPath } from "@/shared/navigation";
import { loginSchema, registerSchema } from "@/shared/schemas";

/*
 * Both forms use method="post" and stay disabled until hydrated: if the page is not interactive
 * yet, a native submission must never put the e-mail and password into the URL (a GET form would).
 */

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const form = useFormErrors();
  const [values, setValues] = useState({ email: "", password: "" });
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(loginSchema, values);
        if (!input) return;
        setPending(true);
        try {
          await api.post("/api/auth/login", input);
          router.push(safeNextPath(next));
          router.refresh();
        } catch (error) {
          form.handleApiError(error);
          setPending(false);
        }
      }}
    >
      <fieldset disabled={!hydrated} className="contents">
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          error={form.fieldErrors.email}
          onChange={(e) => setValues({ ...values, email: e.target.value })}
          onBlur={() => values.email && form.validateField(loginSchema, values, "email")}
        />
        <TextField
          label="Hasło"
          type="password"
          name="password"
          autoComplete="current-password"
          value={values.password}
          error={form.fieldErrors.password}
          onChange={(e) => setValues({ ...values, password: e.target.value })}
        />
        <FormError message={form.formError} />
        <Button type="submit" variant="primary" loading={pending} className="w-full">
          Zaloguj się
        </Button>
        <p className="text-center text-sm text-ink-muted">
          Nie masz konta?{" "}
          <Link href={next ? `/register?next=${encodeURIComponent(next)}` : "/register"} className="rounded font-medium text-accent hover:underline">
            Załóż konto
          </Link>
        </p>
      </fieldset>
    </form>
  );
}

export function RegisterForm({ next }: { next?: string }) {
  const router = useRouter();
  const form = useFormErrors();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [pending, setPending] = useState(false);
  const hydrated = useHydrated();

  const blur = (field: keyof typeof values) => () => {
    if (values[field]) form.validateField(registerSchema, values, field);
  };

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const input = form.validate(registerSchema, values);
        if (!input) return;
        setPending(true);
        try {
          await api.post("/api/auth/register", input);
          router.push(safeNextPath(next));
          router.refresh();
        } catch (error) {
          form.handleApiError(error);
          setPending(false);
        }
      }}
    >
      <fieldset disabled={!hydrated} className="contents">
        <TextField
          label="Imię i nazwisko"
          name="name"
          autoComplete="name"
          value={values.name}
          error={form.fieldErrors.name}
          hint="Tak zobaczą Cię osoby z zespołu."
          onChange={(e) => setValues({ ...values, name: e.target.value })}
          onBlur={blur("name")}
        />
        <TextField
          label="E-mail"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          value={values.email}
          error={form.fieldErrors.email}
          onChange={(e) => setValues({ ...values, email: e.target.value })}
          onBlur={blur("email")}
        />
        <TextField
          label="Hasło"
          type="password"
          name="password"
          autoComplete="new-password"
          value={values.password}
          error={form.fieldErrors.password}
          hint="Co najmniej 8 znaków."
          onChange={(e) => setValues({ ...values, password: e.target.value })}
          onBlur={blur("password")}
        />
        <FormError message={form.formError} />
        <Button type="submit" variant="primary" loading={pending} className="w-full">
          Załóż konto
        </Button>
        <p className="text-center text-sm text-ink-muted">
          Masz już konto?{" "}
          <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="rounded font-medium text-accent hover:underline">
            Zaloguj się
          </Link>
        </p>
      </fieldset>
    </form>
  );
}
