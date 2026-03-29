import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, Shield, ChevronLeft, Loader2 } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

export default function LoginPage() {
  const { login } = useAuth();
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [demoMode, setDemoMode] = useState(false);

  const formatPhone = (val) => {
    const digits = val.replace(/\D/g, '').slice(0, 10);
    setPhone(digits);
  };

  const sendOTP = async () => {
    if (phone.length < 10) { setError('Enter a valid 10-digit number'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/send-otp', { phone: `+91${phone}` });
      if (data.demo) setDemoMode(true);
      setStep('otp');
    } catch (e) {
      const msg = e.response?.data?.detail;
      setError(msg ? formatError(msg) : (e.message || 'Network error. Please check your connection and try again.'));
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async () => {
    if (otp.length < 4) { setError('Enter valid OTP'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/api/auth/verify-otp', { phone: `+91${phone}`, code: otp });
      login(data.user, data.token);
    } catch (e) {
      const msg = e.response?.data?.detail;
      setError(msg ? formatError(msg) : (e.message || 'Verification failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full bg-black flex flex-col" data-testid="login-page">
      {/* Header */}
      <div className="flex-shrink-0 px-4 pt-12 pb-8">
        {step === 'otp' && (
          <button onClick={() => { setStep('phone'); setOtp(''); setError(''); }} className="mb-6 text-white/60 flex items-center gap-1" data-testid="login-back-btn">
            <ChevronLeft size={20} /> Back
          </button>
        )}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
          <h1 className="font-heading text-4xl font-black tracking-tighter text-white leading-none">
            {step === 'phone' ? 'TicketxChange' : 'Verify OTP'}
          </h1>
          <p className="text-white/50 font-body mt-3 text-base">
            {step === 'phone' ? 'Secure ticket resale. Zero scams.' : `Code sent to +91 ${phone}`}
          </p>
        </motion.div>
      </div>

      {/* Content */}
      <div className="flex-1 px-4 flex flex-col">
        <AnimatePresence mode="wait">
          {step === 'phone' ? (
            <motion.div key="phone" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="flex-1 flex flex-col">
              <div className="flex items-center border-b-2 border-white/20 focus-within:border-brand transition-colors py-3">
                <span className="text-white/40 font-mono text-lg mr-2">+91</span>
                <input
                  data-testid="login-phone-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => formatPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="flex-1 bg-transparent text-xl text-white placeholder-white/30 font-mono tracking-widest focus:outline-none"
                  maxLength={10}
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-2 mt-4 text-white/30 text-sm">
                <Shield size={14} className="text-trust" />
                <span>Your number is encrypted & secure</span>
              </div>

              {error && <p className="text-danger text-sm mt-3 font-medium" data-testid="login-error">{error}</p>}

              <div className="mt-auto pb-8">
                <button
                  data-testid="login-send-otp-btn"
                  onClick={sendOTP}
                  disabled={loading || phone.length < 10}
                  className="w-full bg-brand text-black font-bold rounded-full py-4 text-lg flex items-center justify-center gap-2 hover:bg-brand-hover active:scale-[0.98] transition-all disabled:opacity-40 disabled:scale-100"
                >
                  {loading ? <Loader2 size={22} className="animate-spin" /> : <>Continue <ArrowRight size={20} /></>}
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div key="otp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="flex-1 flex flex-col">
              {/* Visible OTP input field */}
              <div className="mt-4">
                <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-3">Enter 6-digit code</label>
                <input
                  data-testid="login-otp-input"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="------"
                  className="w-full text-center text-4xl font-mono tracking-[0.5em] bg-transparent border-b-2 border-white/20 py-4 text-white placeholder-white/20 focus:border-brand focus:outline-none transition-colors"
                  maxLength={6}
                  autoFocus
                  autoComplete="one-time-code"
                />
              </div>

              {/* OTP visual dots */}
              <div className="flex justify-center gap-3 mt-4">
                {[0,1,2,3,4,5].map(i => (
                  <div key={i} className={`w-3 h-3 rounded-full transition-colors ${otp[i] ? 'bg-brand' : 'bg-white/10'}`} />
                ))}
              </div>

              {demoMode && (
                <div className="mt-4 bg-brand/10 border border-brand/20 rounded-xl px-4 py-3 text-center">
                  <p className="text-brand text-xs font-mono font-bold">DEMO MODE</p>
                  <p className="text-white/50 text-xs mt-0.5">Use code: <span className="text-brand font-mono font-bold text-sm">123456</span></p>
                </div>
              )}

              {error && <p className="text-danger text-sm mt-3 text-center font-medium" data-testid="login-otp-error">{error}</p>}

              <button onClick={sendOTP} className="text-brand text-sm font-semibold mt-4 text-center" data-testid="login-resend-btn">
                Resend OTP
              </button>

              <div className="mt-auto pb-8">
                <button
                  data-testid="login-verify-otp-btn"
                  onClick={verifyOTP}
                  disabled={loading || otp.length < 4}
                  className="w-full bg-brand text-black font-bold rounded-full py-4 text-lg flex items-center justify-center gap-2 hover:bg-brand-hover active:scale-[0.98] transition-all disabled:opacity-40"
                >
                  {loading ? <Loader2 size={22} className="animate-spin" /> : <>Verify & Continue <ArrowRight size={20} /></>}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom branding */}
      <div className="flex-shrink-0 pb-6 text-center">
        <p className="text-white/20 text-xs font-mono">SECURED BY ESCROW</p>
      </div>
    </div>
  );
}
