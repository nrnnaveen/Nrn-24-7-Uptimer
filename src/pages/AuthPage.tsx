import React, { useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { BRAND } from '@/config/brand';
import { useAuth } from '@/contexts/AuthContext';
import { isSupabaseConfigured } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

type AuthMode = 'signin' | 'signup' | 'forgot' | 'update_password';

export function AuthPage() {
  const {
    signIn,
    signUp,
    resetPassword,
    updatePassword,
    isPasswordRecovery,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(
    isPasswordRecovery ? 'update_password' : 'signin',
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const activeMode = isPasswordRecovery ? 'update_password' : mode;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isSupabaseConfigured) {
      setErrorMsg(
        'Supabase environment variables are not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
      );
      return;
    }

    setSubmitting(true);

    if (activeMode === 'signin') {
      const { error } = await signIn(email.trim(), password);
      if (error) {
        setErrorMsg(error);
      } else {
        toast.success('Signed in successfully.');
      }
    } else if (activeMode === 'signup') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters.');
        setSubmitting(false);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        setSubmitting(false);
        return;
      }
      const { error, needsConfirmation } = await signUp(email.trim(), password);
      if (error) {
        setErrorMsg(error);
      } else if (needsConfirmation) {
        setInfoMsg(
          'Account created! Check your email inbox to confirm your address before signing in.',
        );
      } else {
        toast.success('Account created and signed in.');
      }
    } else if (activeMode === 'forgot') {
      const { error } = await resetPassword(email.trim());
      if (error) {
        setErrorMsg(error);
      } else {
        setInfoMsg(
          'Password reset link sent. Check your email inbox to continue.',
        );
      }
    } else if (activeMode === 'update_password') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters.');
        setSubmitting(false);
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        setSubmitting(false);
        return;
      }
      const { error } = await updatePassword(password);
      if (error) {
        setErrorMsg(error);
      } else {
        toast.success('Password updated successfully.');
        setMode('signin');
      }
    }

    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#101820] flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2BABC4]/15 border border-[#2BABC4]/30 text-[#2BABC4]">
            <Activity className="h-5 w-5" />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-[#F5F7FA]">
            {BRAND.name}
          </h1>
          <p className="text-xs text-[#9AA7B2] max-w-xs">
            {BRAND.description}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 p-3.5 text-xs text-[#F59E0B] flex items-start gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Supabase Not Configured</p>
              <p className="text-[#F59E0B]/90 mt-0.5">
                Copy <code className="font-mono">.env.example</code> to{' '}
                <code className="font-mono">.env</code> and add your{' '}
                <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono">VITE_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {activeMode === 'signin' && 'Sign in to your account'}
              {activeMode === 'signup' && `Create a ${BRAND.name} account`}
              {activeMode === 'forgot' && 'Reset your password'}
              {activeMode === 'update_password' && 'Set a new password'}
            </CardTitle>
            <CardDescription>
              {activeMode === 'signin' &&
                'Monitor your deployed applications 24/7 from the cloud.'}
              {activeMode === 'signup' &&
                'Start monitoring your Render and web apps in under a minute.'}
              {activeMode === 'forgot' &&
                'Enter your email and we will send you a password reset link.'}
              {activeMode === 'update_password' &&
                'Choose a strong password for your account.'}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444] flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {infoMsg && (
                <div className="rounded-lg border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-2 text-xs text-[#22C55E] flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              {activeMode !== 'update_password' && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-email">Email address</Label>
                  <div className="relative">
                    <Mail className="h-4 w-4 text-[#9AA7B2] absolute left-3 top-2.5" />
                    <Input
                      id="auth-email"
                      type="email"
                      placeholder="you@example.com"
                      className="pl-9"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>
              )}

              {activeMode !== 'forgot' && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="auth-password">
                      {activeMode === 'update_password'
                        ? 'New Password'
                        : 'Password'}
                    </Label>
                    {activeMode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setErrorMsg(null);
                          setInfoMsg(null);
                        }}
                        className="text-xs text-[#2BABC4] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#9AA7B2] absolute left-3 top-2.5" />
                    <Input
                      id="auth-password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete={
                        activeMode === 'signin'
                          ? 'current-password'
                          : 'new-password'
                      }
                    />
                  </div>
                </div>
              )}

              {(activeMode === 'signup' || activeMode === 'update_password') && (
                <div className="space-y-1.5">
                  <Label htmlFor="auth-confirm-password">
                    Confirm Password
                  </Label>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-[#9AA7B2] absolute left-3 top-2.5" />
                    <Input
                      id="auth-confirm-password"
                      type="password"
                      placeholder="••••••••"
                      className="pl-9"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      autoComplete="new-password"
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting
                  ? 'Please wait...'
                  : activeMode === 'signin'
                    ? 'Sign In'
                    : activeMode === 'signup'
                      ? 'Create Account'
                      : activeMode === 'forgot'
                        ? 'Send Reset Link'
                        : 'Update Password'}
              </Button>
            </form>

            {activeMode !== 'update_password' && (
              <div className="mt-5 pt-4 border-t border-[#26323F] text-center text-xs text-[#9AA7B2]">
                {activeMode === 'signin' ? (
                  <>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signup');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-[#2BABC4] font-medium hover:underline cursor-pointer"
                    >
                      Sign up
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setMode('signin');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-[#2BABC4] font-medium hover:underline cursor-pointer"
                    >
                      Sign in
                    </button>
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
