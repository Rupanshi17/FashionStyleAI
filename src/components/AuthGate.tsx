import { useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, Mail, Lock } from 'lucide-react';
import {
  registerWithEmail,
  resetPassword,
  signInWithEmail,
  signInWithGoogle,
} from '../lib/firebase.ts';
import { STUDIO_IMAGES } from '../types.ts';
import { StudioImage } from './StudioImage.tsx';

export function AuthGate() {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function handleGoogle() {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg.replace('Firebase: ', ''));
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (mode === 'reset') {
        await resetPassword(email.trim());
        setNotice('Password reset instructions have been sent to your email.');
      } else if (mode === 'signup') {
        await registerWithEmail(email.trim(), password);
      } else {
        await signInWithEmail(email.trim(), password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      setError(
        msg.includes('operation-not-allowed')
          ? 'Email/password sign-in is not yet enabled on this project. Please use Google Sign-In above.'
          : msg.replace('Firebase: ', ''),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen atelier-canvas flex flex-col">
      <header className="w-full max-w-[1400px] mx-auto px-6 md:px-10 py-6 flex items-center justify-between gap-8">
        <a
          href="/"
          className="font-display text-3xl font-semibold tracking-tight text-[#410711] whitespace-nowrap shrink-0"
        >
          StyleAI
        </a>
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#655558]">
          <a href="#studio-preview" className="hover:text-[#410711] transition-colors whitespace-nowrap shrink-0">
            Virtual Try-On
          </a>
          <a href="#features" className="hover:text-[#410711] transition-colors whitespace-nowrap shrink-0">
            Wardrobe
          </a>
          <a href="#features" className="hover:text-[#410711] transition-colors whitespace-nowrap shrink-0">
            Outfit Planner
          </a>
          <a href="#features" className="hover:text-[#410711] transition-colors whitespace-nowrap shrink-0">
            AI Stylist
          </a>
        </nav>
        <button
          onClick={handleGoogle}
          disabled={loading}
          className="px-5 py-2.5 text-sm font-medium text-white bg-[#410711] hover:bg-[#5c101d] rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
        >
          Sign In
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1400px] mx-auto px-6 md:px-10 pb-16 pt-4">
        <section
          id="studio-preview"
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
        >
          {/* Left Editorial Split */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-8 py-4 lg:py-8">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-[0.18em] text-[#410711]/80 uppercase">
                Personal Wardrobe Atelier
              </p>
              <h1
                className="font-display text-5xl md:text-6xl lg:text-[4.25rem] leading-[1.03] font-medium text-[#1e1617]"
                style={{ textWrap: 'balance' }}
              >
                Wear everything you own with quiet precision.
              </h1>
              <p className="text-base md:text-lg leading-relaxed text-[#655558] max-w-xl">
                Upload your garments for automatic recognition, preview any piece on a model in a clean studio setting, plan your calendar around live weather, and build cohesive outfits exclusively from your closet.
              </p>
            </div>

            {/* Glass Sign-In Card */}
            <div className="glass-card-strong rounded-3xl p-6 md:p-8 max-w-lg">
              <div className="flex items-center justify-between gap-4 mb-5">
                <h2 className="font-display text-2xl font-semibold text-[#1e1617]">
                  {mode === 'signin'
                    ? 'Enter your atelier'
                    : mode === 'signup'
                      ? 'Create your wardrobe'
                      : 'Reset password'}
                </h2>
                <div className="flex items-center gap-1 p-1 rounded-xl bg-[#410711]/6">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signin');
                      setError('');
                      setNotice('');
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      mode === 'signin'
                        ? 'bg-white text-[#410711] shadow-sm'
                        : 'text-[#655558] hover:text-[#1e1617]'
                    }`}
                  >
                    Sign in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('signup');
                      setError('');
                      setNotice('');
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                      mode === 'signup'
                        ? 'bg-white text-[#410711] shadow-sm'
                        : 'text-[#655558] hover:text-[#1e1617]'
                    }`}
                  >
                    Register
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-[#410711] hover:bg-[#5c101d] text-white text-sm font-medium transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>Continue with Google</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3 my-5 text-xs text-[#655558]">
                <span className="h-px flex-1 bg-[#410711]/12" />
                <span>or with email</span>
                <span className="h-px flex-1 bg-[#410711]/12" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#655558] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email address"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-[#410711]/15 text-sm text-[#1e1617] placeholder:text-[#655558]/70 focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
                  />
                </div>
                {mode !== 'reset' && (
                  <div className="relative">
                    <Lock className="w-4 h-4 text-[#655558] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/80 border border-[#410711]/15 text-sm text-[#1e1617] placeholder:text-[#655558]/70 focus:outline-none focus:ring-2 focus:ring-[#410711]/25"
                    />
                  </div>
                )}

                {error && (
                  <p className="text-xs text-[#8f1d2c] bg-[#8f1d2c]/8 rounded-xl px-3.5 py-2.5">
                    {error}
                  </p>
                )}
                {notice && (
                  <p className="text-xs text-[#2b543a] bg-[#2b543a]/10 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{notice}</span>
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  {mode === 'signin' ? (
                    <button
                      type="button"
                      onClick={() => setMode('reset')}
                      className="text-xs text-[#655558] hover:text-[#410711] underline underline-offset-4 cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMode('signin')}
                      className="text-xs text-[#655558] hover:text-[#410711] underline underline-offset-4 cursor-pointer"
                    >
                      Back to sign in
                    </button>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="px-5 py-2 rounded-xl bg-white hover:bg-[#f3ecee] border border-[#410711]/20 text-sm font-medium text-[#410711] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {loading
                      ? 'Please wait'
                      : mode === 'signin'
                        ? 'Sign in'
                        : mode === 'signup'
                          ? 'Create account'
                          : 'Send reset link'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Right Studio Preview Split */}
          <div className="lg:col-span-6 grid grid-cols-12 gap-4 items-stretch min-h-[520px]">
            <div className="col-span-7 glass-card rounded-3xl overflow-hidden relative group">
              <StudioImage
                src={STUDIO_IMAGES.heroModel}
                alt="Studio virtual try-on model wearing deep oxblood silk midi dress"
                className="w-full h-full object-top"
              />
              <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/75 via-black/30 to-transparent text-white">
                <p className="text-xs text-white/80">Virtual Try-On Studio</p>
                <p className="font-display text-2xl font-medium">Oxblood Satin Wrap Dress</p>
              </div>
            </div>
            <div className="col-span-5 flex flex-col gap-4">
              <div className="flex-1 glass-card rounded-3xl overflow-hidden relative">
                <StudioImage
                  src={STUDIO_IMAGES.oxbloodDress}
                  alt="Garment reference image of oxblood satin wrap dress"
                  className="w-full h-full"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/65 via-black/20 to-transparent text-white">
                  <p className="text-xs text-white/85">Uploaded garment</p>
                </div>
              </div>
              <div className="flex-1 glass-card rounded-3xl overflow-hidden relative">
                <StudioImage
                  src={STUDIO_IMAGES.ivoryBlazerLook}
                  alt="Studio lookbook model wearing ivory blazer ensemble"
                  className="w-full h-full object-top"
                />
                <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/65 via-black/20 to-transparent text-white">
                  <p className="text-xs text-white/85">Generated lookbook</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column Feature Row */}
        <section
          id="features"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-12"
        >
          {[
            {
              index: '01',
              title: 'Studio Virtual Try-On',
              body: 'Upload any dress, top, or coat photo and generate a model wearing it inside a clean, bright studio setting.',
            },
            {
              index: '02',
              title: 'Digital Wardrobe',
              body: 'Multi-upload from camera or gallery with automatic category, color, style, and duplicate detection.',
            },
            {
              index: '03',
              title: 'Outfit Generator & Planner',
              body: 'Match only items you own, swap pieces effortlessly, and catch laundry or repetition conflicts on your calendar.',
            },
            {
              index: '04',
              title: 'Live Stylist & Weather',
              body: 'Chat with a stylist grounded in your closet, live city forecasts, and mindful wardrobe-gap recommendations.',
            },
          ].map((feat) => (
            <div key={feat.index} className="glass-card rounded-3xl p-6 space-y-2.5">
              <p className="text-xs font-medium text-[#410711] tabular-nums">{feat.index}.</p>
              <h3 className="font-display text-2xl font-semibold text-[#1e1617]">{feat.title}</h3>
              <p className="text-sm leading-relaxed text-[#655558]">{feat.body}</p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
