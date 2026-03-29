import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowLeft, ShieldCheck, MapPin, Clock, Gavel, MessageCircle, Heart, Share2, AlertTriangle, Loader2 } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bidAmount, setBidAmount] = useState('');
  const [bidding, setBidding] = useState(false);
  const [error, setError] = useState('');
  const [showBidInput, setShowBidInput] = useState(false);

  useEffect(() => {
    api.get(`/api/tickets/${id}`).then(r => {
      setTicket(r.data);
      if (r.data.highest_bid) setBidAmount(String(Math.ceil(r.data.highest_bid * 1.1)));
    }).catch(() => navigate('/')).finally(() => setLoading(false));
  }, [id, navigate]);

  const placeBid = async () => {
    if (!user) { navigate('/login'); return; }
    setBidding(true);
    setError('');
    try {
      await api.post('/api/bids', { ticket_id: id, amount: parseFloat(bidAmount) });
      const { data } = await api.get(`/api/tickets/${id}`);
      setTicket(data);
      setShowBidInput(false);
    } catch (e) {
      setError(formatError(e.response?.data?.detail));
    } finally {
      setBidding(false);
    }
  };

  const startChat = () => {
    if (!user) { navigate('/login'); return; }
    navigate(`/chat?ticket=${id}&seller=${ticket.seller_id}`);
  };

  const buyNow = () => {
    if (!user) { navigate('/login'); return; }
    navigate(`/checkout/${id}`);
  };

  if (loading) return <div className="h-full flex items-center justify-center bg-black"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" /></div>;
  if (!ticket) return null;

  const isAuction = ticket.selling_type === 'auction';
  const isOwner = user && ticket.seller_id === user.id;
  const trustScore = ticket.seller_trust?.score || 50;

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-32" data-testid="ticket-detail-page">
      {/* Image */}
      <div className="relative">
        <div className="aspect-[4/3] w-full">
          {ticket.images?.[0] ? (
            <img src={ticket.images[0]} alt={ticket.event_name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-surface" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-transparent" />
        </div>
        {/* Top nav */}
        <div className="absolute top-0 left-0 right-0 flex items-center justify-between px-4 pt-4">
          <button onClick={() => navigate(-1)} className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/10 flex items-center justify-center" data-testid="ticket-back-btn">
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div className="flex gap-2">
            <button className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/10 flex items-center justify-center"><Heart size={18} className="text-white" /></button>
            <button className="w-10 h-10 rounded-full bg-black/50 backdrop-blur-md border border-white/10 flex items-center justify-center"><Share2 size={18} className="text-white" /></button>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 -mt-8 relative z-10">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          {/* Category + Status */}
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-brand">{ticket.category}</span>
            {isAuction && <span className="bg-danger/20 text-danger text-xs font-bold px-2 py-0.5 rounded-full">LIVE AUCTION</span>}
          </div>

          <h1 className="font-heading text-2xl font-black tracking-tight text-white leading-tight" data-testid="ticket-event-name">{ticket.event_name}</h1>

          {/* Venue & Date */}
          <div className="flex flex-col gap-1.5 mt-3">
            <div className="flex items-center gap-2 text-white/50 text-sm">
              <MapPin size={14} /> {ticket.venue}, {ticket.city}
            </div>
            <div className="flex items-center gap-2 text-white/50 text-sm">
              <Clock size={14} /> {new Date(ticket.event_date).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}
            </div>
          </div>

          {/* Price section */}
          <div className="mt-5 bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
            {isAuction ? (
              <div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-white/40 font-mono uppercase">Current Bid</p>
                    <p className="text-3xl font-mono font-bold text-brand mt-1" data-testid="ticket-price">₹{(ticket.highest_bid || ticket.selling_price || 0).toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-white/40 font-mono uppercase">Bids</p>
                    <p className="text-xl font-mono font-bold text-white mt-1">{ticket.bid_count || 0}</p>
                  </div>
                </div>
                {ticket.auction_end && (
                  <div className="mt-3 flex items-center gap-2 text-white/40 text-xs">
                    <Clock size={12} /> Ends {new Date(ticket.auction_end).toLocaleString()}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs text-white/40 font-mono uppercase">Price</p>
                  <p className="text-3xl font-mono font-bold text-brand mt-1" data-testid="ticket-price">₹{(ticket.selling_price || 0).toLocaleString()}</p>
                </div>
                {ticket.original_price && ticket.original_price !== ticket.selling_price && (
                  <div className="text-right">
                    <p className="text-xs text-white/40">Face value</p>
                    <p className="text-sm font-mono text-white/40 line-through">₹{ticket.original_price.toLocaleString()}</p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Seat Details */}
          {ticket.seat_details && (
            <div className="mt-3 bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
              <p className="text-xs text-white/40 font-mono uppercase mb-1">Seat Details</p>
              <p className="text-sm text-white font-medium">{ticket.seat_details}</p>
            </div>
          )}

          {/* Seller Trust */}
          <div className="mt-3 bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-full bg-trust/10 flex items-center justify-center">
                  <ShieldCheck size={20} className="text-trust" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">{ticket.seller_name || 'Seller'}</p>
                  <p className="text-xs text-white/40">{ticket.seller_trust?.completed_transactions || 0} trades</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 bg-trust/10 text-trust px-3 py-1.5 rounded-full border border-trust/20 text-xs font-bold font-mono" data-testid="seller-trust-score">
                <ShieldCheck size={12} /> {trustScore}/100
              </div>
            </div>
          </div>

          {/* Description */}
          {ticket.description && (
            <div className="mt-3">
              <p className="text-xs text-white/40 font-mono uppercase mb-2">About</p>
              <p className="text-sm text-white/70 font-body leading-relaxed">{ticket.description}</p>
            </div>
          )}

          {/* Bid input */}
          {isAuction && showBidInput && !isOwner && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
              <p className="text-xs text-white/40 font-mono uppercase mb-2">Your Bid</p>
              <div className="flex items-center border-b-2 border-white/20 focus-within:border-brand py-2">
                <span className="text-white/40 font-mono text-lg mr-1">₹</span>
                <input
                  data-testid="bid-amount-input"
                  type="number"
                  value={bidAmount}
                  onChange={e => setBidAmount(e.target.value)}
                  className="flex-1 bg-transparent text-xl font-mono text-white focus:outline-none"
                  placeholder="Enter amount"
                />
              </div>
              {error && <p className="text-danger text-xs mt-2">{error}</p>}
              <button
                data-testid="confirm-bid-btn"
                onClick={placeBid}
                disabled={bidding}
                className="w-full mt-3 bg-danger text-white font-bold rounded-full py-3 text-sm flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50"
              >
                {bidding ? <Loader2 size={18} className="animate-spin" /> : <><Gavel size={16} /> Place Bid</>}
              </button>
            </motion.div>
          )}

          {/* Bids list */}
          {isAuction && ticket.bids && ticket.bids.length > 0 && (
            <div className="mt-4">
              <p className="text-xs text-white/40 font-mono uppercase mb-2">Recent Bids</p>
              <div className="space-y-2">
                {ticket.bids.slice(0, 5).map((b, i) => (
                  <div key={b.id} className="flex items-center justify-between bg-[#0A0A0A] border border-white/5 rounded-xl px-3 py-2">
                    <span className="text-sm text-white/60">{b.bidder_name || 'Bidder'}</span>
                    <span className={`font-mono text-sm font-bold ${i === 0 ? 'text-brand' : 'text-white/50'}`}>₹{b.amount.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {/* Fixed bottom actions */}
      {!isOwner && (
        <div className="fixed bottom-0 left-0 right-0 bg-black/90 backdrop-blur-xl border-t border-white/10 px-4 py-3 safe-bottom z-40" data-testid="ticket-actions">
          <div className="flex gap-2">
            {isAuction ? (
              <>
                <button onClick={startChat} className="flex-1 bg-white/5 text-white font-semibold rounded-full py-3.5 border border-white/10 flex items-center justify-center gap-2 text-sm active:scale-[0.98]" data-testid="chat-seller-btn">
                  <MessageCircle size={16} /> Chat
                </button>
                <button onClick={() => setShowBidInput(!showBidInput)} className="flex-[2] bg-danger text-white font-bold rounded-full py-3.5 flex items-center justify-center gap-2 text-sm active:scale-[0.98] animate-pulse-glow" data-testid="place-bid-btn">
                  <Gavel size={16} /> Place Bid
                </button>
              </>
            ) : (
              <>
                <button onClick={startChat} className="flex-1 bg-white/5 text-white font-semibold rounded-full py-3.5 border border-white/10 flex items-center justify-center gap-2 text-sm active:scale-[0.98]" data-testid="chat-seller-btn">
                  <MessageCircle size={16} /> Negotiate
                </button>
                <button onClick={buyNow} className="flex-[2] bg-brand text-black font-bold rounded-full py-3.5 flex items-center justify-center gap-2 text-sm active:scale-[0.98]" data-testid="buy-now-btn">
                  Buy Now &middot; ₹{(ticket.selling_price || 0).toLocaleString()}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
