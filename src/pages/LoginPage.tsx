import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'framer-motion';
import { ArrowRight, CircleCheck, Eye, EyeOff, Lock, Mail, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Button, Input } from '@/components/ui';
import { getErrorMessage } from '@/lib/utils';

const schema = z.object({
  email: z.string().trim().min(1, 'Login (email)ni kiriting').email("Login email manzilida bo'lishi kerak"),
  password: z.string().min(6, "Parol kamida 6 ta belgi"),
});
type FormValues = z.infer<typeof schema>;

const FEATURES = [
  'Haftalik video montaj va oblojka topshiriqlari',
  'Xodim bajargan ishini topshiradi, direktor tasdiqlaydi',
  'Kunlik va oylik daromad tasdiqlangan ishlardan hisoblanadi',
];

export function LoginPage() {
  const { session, signIn, authError } = useAuth();
  const { resolved, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const [showPw, setShowPw] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });

  if (session) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />;
  }

  const onSubmit = async (v: FormValues) => {
    setFormError(null);
    try {
      await signIn(v.email, v.password);
      navigate('/', { replace: true });
    } catch (e) {
      setFormError(getErrorMessage(e));
    }
  };

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      {/* Brend paneli */}
      <div className="relative hidden overflow-hidden bg-sidebar p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -right-40 -top-40 size-[520px] rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #2878c7 0%, transparent 65%)' }}
        />
        <div className="relative flex items-center gap-3">
          <img src="/navoiyliklar-logo.webp" alt="Navoiyliklar logotipi" className="size-16 rounded-xl object-contain" />
          <div>
            <p className="text-lg font-bold">Navoiyliklar</p>
            <p className="text-xs text-zinc-400">Axborot agentligi ish nazorati</p>
          </div>
        </div>

        <div className="relative max-w-lg">
          <motion.h1
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="text-4xl font-bold leading-tight tracking-tight"
          >
            Haftalik ishlar — <span className="text-brand-400">aniq nazoratda</span> va hisobda.
          </motion.h1>
          <ul className="mt-8 space-y-3.5">
            {FEATURES.map((f, i) => (
              <motion.li
                key={f}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + i * 0.08 }}
                className="flex items-start gap-3 text-[15px] text-zinc-300"
              >
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-brand-400" />
                {f}
              </motion.li>
            ))}
          </ul>

        </div>

        <p className="relative text-xs text-zinc-500">© {new Date().getFullYear()} Navoiyliklar</p>
      </div>

      {/* Forma */}
      <div className="relative flex items-center justify-center p-6 sm:p-10">
        <button
          onClick={toggle}
          className="absolute right-5 top-5 rounded-xl p-2.5 text-zinc-500 transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
          aria-label="Mavzuni almashtirish"
        >
          {resolved === 'dark' ? <Sun className="size-5" /> : <Moon className="size-5" />}
        </button>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src="/navoiyliklar-logo.webp" alt="Navoiyliklar logotipi" className="size-14 rounded-xl object-contain" />
            <p className="text-lg font-bold">Navoiyliklar</p>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">Tizimga kirish</h2>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">Hisobingiz ma'lumotlarini kiriting</p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-4" noValidate>
            <Input
              label="Login (email)"
              type="email"
              autoComplete="email"
              placeholder="siz@kompaniya.uz"
              leftIcon={<Mail />}
              error={errors.email?.message}
              {...register('email')}
            />
            <div className="relative">
              <Input
                label="Parol"
                type={showPw ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="••••••••"
                leftIcon={<Lock />}
                error={errors.password?.message}
                className="pr-10"
                {...register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                className="absolute right-3 top-[34px] rounded p-0.5 text-zinc-400 hover:text-zinc-600"
                aria-label={showPw ? 'Parolni yashirish' : "Parolni ko'rsatish"}
              >
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>

            {(formError || authError) && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {formError ?? authError}
              </p>
            )}

            <Button type="submit" size="lg" className="w-full" loading={isSubmitting} iconRight={<ArrowRight className="size-4" />}>
              Kirish
            </Button>
          </form>

          <p className="mt-8 text-center text-xs text-zinc-400">
            Hisob yo'qmi? Administratoringizga murojaat qiling.
          </p>
        </motion.div>
      </div>
    </div>
  );
}
