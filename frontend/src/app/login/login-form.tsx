"use client";

import { Sprout } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { Input } from "@/components/ui/form-fields";
import { useSession } from "@/lib/auth/session";
import { homePath } from "@/lib/navigation";

export function LoginForm() {
  const { user, isExpired, login } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [missing, setMissing] = useState({ email: false, password: false });
  const [error, setError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Covers both a successful login and opening /login while signed in.
  useEffect(() => {
    if (user) router.replace(homePath(user.role));
  }, [user, router]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const blank = { email: email.trim() === "", password: password === "" };
    setMissing(blank);
    setError(null);
    if (blank.email || blank.password) return;

    setIsSubmitting(true);
    try {
      await login({ email: email.trim(), password });
    } catch (caught) {
      setError(caught);
      setPassword("");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-soil px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <p className="flex items-center gap-3 text-xl font-semibold text-white">
          <Sprout aria-hidden className="size-7 text-wheat" />
          Çiftlik Yönetim Sistemi
        </p>
        <form
          noValidate
          onSubmit={handleSubmit}
          className="flex flex-col gap-5 rounded-xl bg-surface p-6"
        >
          <h1 className="text-lg font-semibold">Giriş yapın</h1>
          {isExpired && !error && (
            <p role="status" className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
              Oturumunuz sona erdi. Devam etmek için yeniden giriş yapın.
            </p>
          )}
          <Input
            label="E-posta"
            type="email"
            name="email"
            autoComplete="username"
            required
            value={email}
            error={missing.email ? "E-posta adresinizi girin." : undefined}
            onChange={(event) => setEmail(event.target.value)}
          />
          <Input
            label="Şifre"
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            error={missing.password ? "Şifrenizi girin." : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
          <FormError error={error} />
          <Button type="submit" isLoading={isSubmitting}>
            Giriş yap
          </Button>
        </form>
      </div>
    </main>
  );
}
