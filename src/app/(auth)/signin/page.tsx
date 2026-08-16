'use client';

import { Suspense, useState, FormEvent } from 'react';
import { signIn } from 'next-auth/react';
import { useSearchParams } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, CheckCircle2, Loader2, Sparkles } from 'lucide-react';

// NextAuth maps internal failure reasons to short codes appended as
// ?error=... on redirect back to this page (see src/lib/auth.ts pages.signIn).
// Map them to plain-language copy instead of showing the raw code.
const ERROR_MESSAGES: Record<string, string> = {
  OAuthSignin: 'Could not start Google sign-in. Please try again.',
  OAuthCallback: 'Google sign-in did not complete. Please try again.',
  OAuthAccountNotLinked: 'That email is already linked to a different sign-in method.',
  EmailSignin: 'Could not send the sign-in email. Please try again.',
  Verification: 'That sign-in link has expired or was already used.',
  Default: 'Something went wrong signing you in. Please try again.',
};

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.28-1.93-6.14-4.53H2.18v2.85A11 11 0 0 0 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.86 14.1a6.6 6.6 0 0 1 0-4.2V7.05H2.18a11 11 0 0 0 0 9.9l3.68-2.85z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1a11 11 0 0 0-9.82 6.05l3.68 2.85c.86-2.6 3.28-4.52 6.14-4.52z"
        fill="#EA4335"
      />
    </svg>
  );
}

function SignInForm() {
  const searchParams = useSearchParams();
  const urlError = searchParams.get('error');

  const [email, setEmail] = useState('');
  const [isEmailLoading, setIsEmailLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [error, setError] = useState(
    urlError ? ERROR_MESSAGES[urlError] || ERROR_MESSAGES.Default : ''
  );

  const isLoading = isEmailLoading || isGoogleLoading;

  const handleEmailSignIn = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsEmailLoading(true);
    setError('');

    try {
      const result = await signIn('email', {
        email,
        redirect: false,
      });

      // NextAuth's redirect:false email flow does not reliably set
      // result.error on failure — a failed request instead returns a url
      // pointing at /api/auth/error. Treat either signal as a failure so we
      // never show "check your email" when nothing was sent.
      const failed = result?.error || result?.ok === false || result?.url?.includes('/api/auth/error');

      if (failed) {
        setError(ERROR_MESSAGES.EmailSignin);
      } else {
        setEmailSent(true);
      }
    } catch {
      setError(ERROR_MESSAGES.Default);
    } finally {
      setIsEmailLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    setError('');
    try {
      await signIn('google', { redirect: true, callbackUrl: '/dashboard' });
    } catch {
      setError('Failed to sign in with Google. Please try again.');
      setIsGoogleLoading(false);
    }
  };

  if (emailSent) {
    return (
      <Card className="w-full max-w-sm shadow-lg border-border/60">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="size-5 text-primary" />
          </div>
          <CardTitle>Check your email</CardTitle>
          <CardDescription>We sent a sign-in link to {email}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Click the link in your email to sign in. The link expires in 24 hours.
          </p>
          <Button
            variant="outline"
            onClick={() => {
              setEmailSent(false);
              setEmail('');
            }}
            className="w-full"
          >
            Back to sign in
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="w-full max-w-sm shadow-lg border-border/60">
      <CardHeader className="items-center text-center">
        <div className="mb-2 flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Sparkles className="size-5" />
        </div>
        <CardTitle className="text-xl">Welcome back</CardTitle>
        <CardDescription>Sign in to your Career Intelligence Platform account</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertCircle />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full"
          >
            {isGoogleLoading ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
            Continue with Google
          </Button>

          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or continue with email</span>
            </div>
          </div>

          <form onSubmit={handleEmailSignIn} className="space-y-3">
            <Field>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                required
              />
            </Field>
            <Button type="submit" disabled={isLoading || !email} className="w-full">
              {isEmailLoading && <Loader2 className="animate-spin" />}
              {isEmailLoading ? 'Sending link...' : 'Send sign-in link'}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}

export default function SignInPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-muted/40 to-background px-4">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
      <p className="mt-6 text-xs text-muted-foreground">
        By signing in, you agree to our{' '}
        <a href="/terms" className="underline">Terms of Service</a> and{' '}
        <a href="/privacy-policy" className="underline">Privacy Policy</a>.
      </p>
    </div>
  );
}
