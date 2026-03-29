import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, Flame, Music, Trophy, Laugh, Sparkles, ChevronRight, MapPin, Clock } from 'lucide-react';
import api from '../utils/api';

const CATEGORY_ICONS = {
  concert: Music, sports: Trophy, festival: Flame, comedy: Laugh,
  theatre: Sparkles, conference: Sparkles, other: Sparkles,
};

function TicketCard({ ticket, index }) {
  const navigate = useNavigate();
  const Icon = CATEGORY_ICONS[ticket.category] || Sparkles;
  const isAuction = ticket.selling_type === 'auction';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05, duration: 0.3 }}
      onClick={() => navigate(`/ticket/${ticket.id}`)}
      className="bg-[#0A0A0A] border border-white/10 rounded-2xl overflow-hidden hover:border-white/20 transition-colors cursor-pointer active:scale-[0.98]"
      data-testid={`ticket-card-${ticket.id}`}
    >
      <div className="relative w-full aspect-[4/3]">
        {ticket.images?.[0] ? (
          <img src={ticket.images[0]} alt={ticket.event_name} className="w-full h-full object-cover" loading="lazy" />
        ) : (
          <div className="w-full h-full bg-surface flex items-center justify-center">
            <Icon size={40} className="text-white/20" />
          </div>
        )}
        <div className="absolute top-3 right-3 bg-black/80 backdrop-blur-md text-white font-mono px-3 py-1 rounded-full border border-white/10 text-sm">
          {isAuction ? `Bid ₹${(ticket.highest_bid || ticket.selling_price || 0).toLocaleString()}` : `₹${(ticket.selling_price || 0).toLocaleString()}`}
        </div>
        {isAuction && (
          <div className="absolute top-3 left-3 bg-danger/90 text-white text-xs font-bold px-2 py-1 rounded-full flex items-center gap-1">
            <Clock size={10} /> AUCTION
          </div>
        )}
      </div>
      <div className="p-4 flex flex-col gap-1.5">
        <div className="flex items-center gap-1.5">
          <Icon size={14} className="text-brand" />
          <span className="text-xs font-bold uppercase tracking-wider text-brand">{ticket.category}</span>
        </div>
        <h3 className="font-heading font-bold text-white text-base leading-tight truncate">{ticket.event_name}</h3>
        <div className="flex items-center gap-1 text-white/40 text-xs">
          <MapPin size={12} />
          <span>{ticket.venue}, {ticket.city}</span>
        </div>
        <div className="flex items-center gap-1 text-white/30 text-xs">
          <Clock size={12} />
          <span>{new Date(ticket.event_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
        </div>
      </div>
    </motion.div>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [trending, setTrending] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [ticketsRes, trendingRes, catRes] = await Promise.all([
          api.get('/api/tickets?limit=20'),
          api.get('/api/tickets/trending'),
          api.get('/api/categories'),
        ]);
        setTickets(ticketsRes.data.tickets);
        setTrending(trendingRes.data.tickets);
        setCategories(catRes.data.categories);
      } catch (e) {
        console.error('Failed to load data', e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center bg-black">
        <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="home-page">
      {/* Header */}
      <div className="px-4 pt-6 pb-4">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-xs font-mono text-brand font-bold tracking-[0.2em] uppercase">TicketxChange</p>
          <h1 className="font-heading text-3xl font-black tracking-tighter text-white mt-1">Discover Events</h1>
        </motion.div>

        {/* Search bar */}
        <div
          onClick={() => navigate('/search')}
          className="mt-4 flex items-center gap-3 bg-white/5 border border-white/10 rounded-2xl px-4 py-3 cursor-pointer active:bg-white/10 transition-colors"
          data-testid="home-search-bar"
        >
          <Search size={18} className="text-white/30" />
          <span className="text-white/30 font-body text-sm">Search events, venues, cities...</span>
        </div>
      </div>

      {/* Categories */}
      <div className="px-4 mb-5">
        <div className="flex gap-2 overflow-x-auto hide-scrollbar">
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat.id] || Sparkles;
            return (
              <button
                key={cat.id}
                onClick={() => navigate(`/search?category=${cat.id}`)}
                className="flex-shrink-0 flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-4 py-2 text-sm text-white/70 font-medium hover:bg-white/10 transition-colors active:scale-95"
                data-testid={`category-${cat.id}`}
              >
                <Icon size={14} />
                {cat.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Trending */}
      {trending.length > 0 && (
        <div className="mb-6">
          <div className="flex items-center justify-between px-4 mb-3">
            <h2 className="font-heading text-lg font-bold text-white flex items-center gap-2">
              <Flame size={18} className="text-danger" /> Trending
            </h2>
            <button onClick={() => navigate('/search?sort=popular')} className="text-brand text-xs font-bold flex items-center gap-1" data-testid="view-all-trending">
              View All <ChevronRight size={14} />
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto hide-scrollbar px-4">
            {trending.slice(0, 5).map((t, i) => (
              <div key={t.id} onClick={() => navigate(`/ticket/${t.id}`)} className="flex-shrink-0 w-[260px] cursor-pointer active:scale-[0.98] transition-transform" data-testid={`trending-${t.id}`}>
                <div className="relative rounded-2xl overflow-hidden aspect-[3/2]">
                  {t.images?.[0] ? (
                    <img src={t.images[0]} alt={t.event_name} className="w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="w-full h-full bg-surface" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3">
                    <p className="text-white font-heading font-bold text-sm truncate">{t.event_name}</p>
                    <p className="text-white/50 text-xs mt-0.5">{t.city} &middot; ₹{(t.selling_price || 0).toLocaleString()}</p>
                  </div>
                  {t.selling_type === 'auction' && (
                    <div className="absolute top-2 left-2 bg-danger text-white text-[10px] font-bold px-2 py-0.5 rounded-full">LIVE AUCTION</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* All Tickets */}
      <div className="px-4">
        <h2 className="font-heading text-lg font-bold text-white mb-3">All Tickets</h2>
        <div className="grid grid-cols-2 gap-3">
          {tickets.map((t, i) => (
            <TicketCard key={t.id} ticket={t} index={i} />
          ))}
        </div>
        {tickets.length === 0 && (
          <div className="text-center py-12 text-white/30">
            <p className="font-body text-lg">No tickets available yet</p>
            <p className="text-sm mt-1">Be the first to list one!</p>
          </div>
        )}
      </div>
    </div>
  );
}
