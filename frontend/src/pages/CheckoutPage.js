import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldCheck, Lock, Loader2, Check, CreditCard } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

export default function CheckoutPage() {
  const { ticketId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [step, setStep] = useState('review');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/api/tickets/${ticketId}`).then(r => setTicket(r.data)).catch(() => navigate('/')).finally(() => setLoading(false));
  }, [ticketId, navigate]);

  const createOrder = async () => {
    setProcessing(true);
    setError('');
    try {
      const { data } = await api.post('/api/payments/create-order', { ticket_id: ticketId });
      setOrder(data);
      setStep('payment');
    } catch (e) {
      setError(formatError(e.response?.data?.detail));
    } finally {
      setProcessing(false);
    }
  };

  const simulatePayment = async () => {
    setProcessing(true);
    setError('');
    try {
      await api.post('/api/payments/verify', {
        order_id: order.order_id,
        payment_id: `pay_sim_${Date.now()}`,
        signature: `sig_sim_${Date.now()}`,
      });
      setStep('success');
    } catch (e) {
      setError(formatError(e.response?.data?.detail));
    } finally {
      setProcessing(false);
    }
  };

  if (loading) return <div className="h-full flex items-center justify-center bg-black"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" /></div>;
  if (!ticket) return null;

  const price = ticket.selling_type === 'auction' ? (ticket.highest_bid || ticket.selling_price) : ticket.selling_price;
  const fee = Math.round(price * 0.05);
  const total = price + fee;

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="checkout-page">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-xl border-b border-white/5 px-4 py-3 flex items-center gap-3">
        <button onClick={() => navigate(-1)} className="text-white/60" data-testid="checkout-back-btn">
          <ArrowLeft size={22} />
        </button>
        <h1 className="font-heading text-lg font-bold text-white">Checkout</h1>
      </div>

      <div className="px-4 pt-4">
        {step === 'review' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            {/* Ticket summary */}
            <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
              <div className="flex gap-3">
                <div className="w-16 h-16 rounded-xl overflow-hidden flex-shrink-0">
                  {ticket.images?.[0] ? <img src={ticket.images[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-surface" />}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-heading font-bold text-white text-sm truncate">{ticket.event_name}</h3>
                  <p className="text-white/40 text-xs">{ticket.venue}, {ticket.city}</p>
                  <p className="text-white/30 text-xs">{ticket.seat_details}</p>
                </div>
              </div>
            </div>

            {/* Price breakdown */}
            <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-4 space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-white/50">Ticket Price</span>
                <span className="text-white font-mono">₹{price.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-white/50">Platform Fee (5%)</span>
                <span className="text-white font-mono">₹{fee.toLocaleString()}</span>
              </div>
              <div className="border-t border-white/10 pt-3 flex justify-between">
                <span className="text-white font-semibold">Total</span>
                <span className="text-brand font-mono font-bold text-xl" data-testid="checkout-total">₹{total.toLocaleString()}</span>
              </div>
            </div>

            {/* Escrow notice */}
            <div className="flex items-start gap-3 bg-trust/5 border border-trust/20 rounded-2xl p-4">
              <ShieldCheck size={20} className="text-trust flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-white font-semibold">Escrow Protected</p>
                <p className="text-xs text-white/40 mt-1">Your payment is held securely until the ticket is verified. Full refund if anything goes wrong.</p>
              </div>
            </div>

            {error && <p className="text-danger text-sm" data-testid="checkout-error">{error}</p>}

            <button onClick={createOrder} disabled={processing} className="w-full bg-brand text-black font-bold rounded-full py-4 text-base flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50" data-testid="checkout-proceed-btn">
              {processing ? <Loader2 size={20} className="animate-spin" /> : <><Lock size={16} /> Proceed to Pay ₹{total.toLocaleString()}</>}
            </button>
          </motion.div>
        )}

        {step === 'payment' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <div className="text-center py-4">
              <p className="text-xs font-mono text-white/40 uppercase tracking-wider">Order ID</p>
              <p className="font-mono text-sm text-white mt-1">{order?.order_id}</p>
            </div>

            <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-6 text-center">
              <CreditCard size={40} className="text-brand mx-auto mb-3" />
              <p className="text-white font-heading font-bold text-lg">Simulated Payment</p>
              <p className="text-white/40 text-sm mt-1">This is a demo payment flow. In production, Razorpay will handle UPI/Cards.</p>
              <p className="text-brand font-mono text-3xl font-bold mt-4">₹{total.toLocaleString()}</p>
            </div>

            {error && <p className="text-danger text-sm">{error}</p>}

            <button onClick={simulatePayment} disabled={processing} className="w-full bg-brand text-black font-bold rounded-full py-4 text-base flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50" data-testid="checkout-pay-btn">
              {processing ? <Loader2 size={20} className="animate-spin" /> : <><Check size={18} /> Confirm Payment</>}
            </button>
          </motion.div>
        )}

        {step === 'success' && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-brand/20 flex items-center justify-center mx-auto mb-4">
              <Check size={40} className="text-brand" />
            </div>
            <h2 className="font-heading text-2xl font-black text-white">Payment Successful!</h2>
            <p className="text-white/50 mt-2">Your payment is held in escrow until ticket verification.</p>
            <p className="font-mono text-xs text-white/30 mt-3">Order: {order?.order_id}</p>

            <div className="flex gap-3 mt-8">
              <button onClick={() => navigate('/')} className="flex-1 bg-white/5 border border-white/10 text-white font-semibold rounded-full py-3 text-sm">Home</button>
              <button onClick={() => navigate('/profile')} className="flex-1 bg-brand text-black font-bold rounded-full py-3 text-sm">My Orders</button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
