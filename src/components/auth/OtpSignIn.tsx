import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, Phone, ShieldCheck } from 'lucide-react';
import { AuthFlowError, useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { isValidEmail, normalizePhone } from '../../lib/validation';
import Button from '../ui/Button';
import Input from '../ui/Input';
import OtpInput from './OtpInput';

type Method = 'email' | 'phone';
type Step = 'request' | 'verify';

const RESEND_SECONDS = 60;
const MAX_VERIFY_ATTEMPTS = 5;

interface OtpSignInProps {
  /** Called once the OTP has been verified and Supabase created the session. */
  onSuccess: () => void;
  /** Admin sign-in never creates new accounts. */
  allowSignUp?: boolean;
  /** Phone OTP needs a paid SMS provider; admin screens may hide it. */
  allowPhone?: boolean;
  submitLabel?: string;
}

export const OtpSignIn: React.FC<OtpSignInProps> = ({
  onSuccess,
  allowSignUp = true,
  allowPhone = true,
  submitLabel = 'Send OTP',
}) => {
  const { sendEmailOtp, verifyEmailOtp, sendPhoneOtp, verifyPhoneOtp } = useAuth();
  const { addToast } = useToast();

  const [method, setMethod] = useState<Method>('email');
  const [step, setStep] = useState<Step>('request');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const target = method === 'email' ? email.trim().toLowerCase() : normalizePhone(phone) ?? '';

  const send = useCallback(async () => {
    setError('');
    if (method === 'email' && !isValidEmail(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (method === 'phone' && !normalizePhone(phone)) {
      setError('Enter a valid mobile number, e.g. 98765 43210 or +91 98765 43210.');
      return;
    }
    setSending(true);
    try {
      if (method === 'email') await sendEmailOtp(email, { createUser: allowSignUp });
      else await sendPhoneOtp(normalizePhone(phone) as string, { createUser: allowSignUp });
      if (!mounted.current) return;
      setStep('verify');
      setCode('');
      setAttempts(0);
      setCooldown(RESEND_SECONDS);
      addToast(`Verification code sent to ${method === 'email' ? email.trim() : normalizePhone(phone)}`, 'success');
    } catch (e) {
      if (!mounted.current) return;
      const err = e as AuthFlowError;
      setError(err.message);
      // Supabase's own rate limit: block quick re-tries on the client too.
      if (err.code === 'rate_limited') setCooldown(RESEND_SECONDS);
    } finally {
      if (mounted.current) setSending(false);
    }
  }, [method, email, phone, allowSignUp, sendEmailOtp, sendPhoneOtp, addToast]);

  const verify = useCallback(
    async (token: string) => {
      if (token.length !== 6 || verifying) return;
      if (attempts >= MAX_VERIFY_ATTEMPTS) {
        setError('Too many incorrect attempts. Please request a new code.');
        return;
      }
      setError('');
      setVerifying(true);
      try {
        if (method === 'email') await verifyEmailOtp(email, token);
        else await verifyPhoneOtp(normalizePhone(phone) as string, token);
        if (!mounted.current) return;
        addToast('Verified. You are signed in.', 'success');
        onSuccess();
      } catch (e) {
        if (!mounted.current) return;
        setAttempts((n) => n + 1);
        setError((e as AuthFlowError).message);
        setCode('');
      } finally {
        if (mounted.current) setVerifying(false);
      }
    },
    [method, email, phone, attempts, verifying, verifyEmailOtp, verifyPhoneOtp, addToast, onSuccess]
  );

  const switchMethod = (next: Method) => {
    setMethod(next);
    setError('');
  };

  if (step === 'verify') {
    return (
      <div className="space-y-6" aria-live="polite">
        <button
          type="button"
          onClick={() => {
            setStep('request');
            setError('');
            setCode('');
          }}
          className="inline-flex items-center gap-1 text-xs text-mutedGray hover:text-forest cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Change {method === 'email' ? 'email' : 'number'}
        </button>

        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-full bg-forest/10 text-forest flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-bold text-forest">Enter verification code</h3>
          <p className="text-xs text-mutedGray">
            We sent a 6-digit code to <strong className="text-charcoal break-all">{target}</strong>
          </p>
        </div>

        <OtpInput value={code} onChange={setCode} onComplete={verify} disabled={verifying} hasError={Boolean(error)} />

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
            <span>{error}</span>
          </div>
        )}

        <Button
          type="button"
          variant="primary"
          size="md"
          className="w-full"
          isLoading={verifying}
          disabled={code.length !== 6 || verifying}
          onClick={() => verify(code)}
          leftIcon={<CheckCircle2 className="w-4 h-4" />}
        >
          Verify &amp; Continue
        </Button>

        <div className="text-center text-xs text-mutedGray">
          Didn't get it?{' '}
          {cooldown > 0 ? (
            <span>Resend available in {cooldown}s</span>
          ) : (
            <button
              type="button"
              onClick={send}
              disabled={sending}
              className="font-semibold text-forest hover:text-gold cursor-pointer disabled:opacity-50"
            >
              {sending ? 'Sending…' : 'Resend OTP'}
            </button>
          )}
          {method === 'email' && <p className="mt-1.5">Check your spam folder if it does not arrive within a minute.</p>}
        </div>
      </div>
    );
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (cooldown > 0 && error) return;
        void send();
      }}
    >
      {allowPhone && (
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-100" role="tablist" aria-label="Sign-in method">
          {(['email', 'phone'] as Method[]).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={method === m}
              onClick={() => switchMethod(m)}
              className={`flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                method === m ? 'bg-white text-forest shadow-sm' : 'text-mutedGray hover:text-charcoal'
              }`}
            >
              {m === 'email' ? <Mail className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
              {m === 'email' ? 'Email OTP' : 'Phone OTP'}
            </button>
          ))}
        </div>
      )}

      {method === 'email' ? (
        <Input
          label="Email address"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leftIcon={<Mail className="w-4 h-4" />}
        />
      ) : (
        <div className="space-y-2">
          <Input
            label="Mobile number"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            placeholder="98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            leftIcon={<Phone className="w-4 h-4" />}
            helperText="Indian numbers are assumed (+91). For other countries start with + and the country code."
          />
          <p className="text-[11px] text-mutedGray">
            SMS delivery depends on the site's SMS provider and may not be available; Email OTP is the most reliable option.
          </p>
        </div>
      )}

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-px" />
          <span>{error}</span>
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="md"
        className="w-full"
        isLoading={sending}
        disabled={sending || cooldown > 0}
      >
        {cooldown > 0 ? `Try again in ${cooldown}s` : submitLabel}
      </Button>

      <p className="text-[11px] text-center text-mutedGray">
        No password needed. We'll send a one-time code to verify it's you.
      </p>
    </form>
  );
};

export default OtpSignIn;
