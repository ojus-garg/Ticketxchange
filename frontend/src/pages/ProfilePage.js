import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ShieldCheck, Ticket, CreditCard, Star, ChevronRight, LogOut, Edit3, Loader2, Settings } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

export default function ProfilePage() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [tab, setTab] = useState('listings');
  const [listings, setListings] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [city, setCity] = useState(user?.city || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadData();
  }, [tab]); // eslint-disable-line

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'listings') {
        const { data } = await api.get('/api/tickets/my-listings');
        setListings(data.tickets);
      } else {
        const { data } = await api.get('/api/payments/history');
        setOrders(data.orders);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      const { data } = await api.put('/api/users/profile', { name, email, city });
      updateUser(data.user);
      setEditing(false);
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  const trustScore = user?.trust_score?.score || 50;
  const statusColor = trustScore >= 70 ? 'text-brand' : trustScore >= 40 ? 'text-yellow-400' : 'text-danger';

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="profile-page">
      {/* Header */}
      <div className="px-4 pt-6 pb-4">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-heading text-2xl font-black tracking-tight text-white">Profile</h1>
          <div className="flex gap-2">
            {user?.role === 'admin' && (
              <button onClick={() => navigate('/admin')} className="p-2 rounded-xl bg-white/5 border border-white/10" data-testid="admin-panel-btn">
                <Settings size={18} className="text-white/60" />
              </button>
            )}
            <button onClick={logout} className="p-2 rounded-xl bg-white/5 border border-white/10" data-testid="logout-btn">
              <LogOut size={18} className="text-danger" />
            </button>
          </div>
        </div>

        {/* Profile card */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-brand/20 flex items-center justify-center text-brand text-2xl font-heading font-black">
              {(user?.name || user?.phone || 'U')[0].toUpperCase()}
            </div>
            <div className="flex-1">
              {editing ? (
                <div className="space-y-2">
                  <input data-testid="profile-name-input" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" className="w-full bg-transparent border-b border-white/20 py-1 text-white text-sm focus:border-brand focus:outline-none" />
                  <input data-testid="profile-email-input" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email (optional)" className="w-full bg-transparent border-b border-white/20 py-1 text-white text-sm focus:border-brand focus:outline-none" />
                  <input data-testid="profile-city-input" value={city} onChange={e => setCity(e.target.value)} placeholder="City" className="w-full bg-transparent border-b border-white/20 py-1 text-white text-sm focus:border-brand focus:outline-none" />
                  <div className="flex gap-2 pt-1">
                    <button onClick={() => setEditing(false)} className="px-3 py-1 text-xs text-white/40">Cancel</button>
                    <button onClick={saveProfile} disabled={saving} className="px-3 py-1 text-xs bg-brand text-black font-bold rounded-full" data-testid="profile-save-btn">
                      {saving ? <Loader2 size={12} className="animate-spin" /> : 'Save'}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center gap-2">
                    <h2 className="font-heading font-bold text-white text-lg">{user?.name || 'Set your name'}</h2>
                    <button onClick={() => setEditing(true)} className="text-white/30" data-testid="profile-edit-btn"><Edit3 size={14} /></button>
                  </div>
                  <p className="text-white/40 text-sm font-mono">{user?.phone}</p>
                  {user?.email && <p className="text-white/30 text-xs">{user.email}</p>}
                </>
              )}
            </div>
          </div>

          {/* Trust score */}
          <div className="mt-4 flex items-center gap-3">
            <div className={`flex items-center gap-1.5 bg-trust/10 text-trust px-3 py-1.5 rounded-full border border-trust/20 text-xs font-bold font-mono`} data-testid="profile-trust-badge">
              <ShieldCheck size={12} /> {trustScore}/100
            </div>
            <div className="flex items-center gap-1 text-white/40 text-xs">
              <Star size={12} className="text-yellow-400" />
              <span>{user?.trust_score?.avg_rating || 0} rating</span>
            </div>
            <span className="text-white/20 text-xs">{user?.trust_score?.completed_transactions || 0} trades</span>
          </div>
        </motion.div>
      </div>

      {/* Tabs */}
      <div className="px-4 mb-4">
        <div className="flex bg-white/5 rounded-xl p-1">
          <button onClick={() => setTab('listings')} className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'listings' ? 'bg-white/10 text-white' : 'text-white/40'}`} data-testid="profile-tab-listings">
            <Ticket size={14} className="inline mr-1" /> Listings
          </button>
          <button onClick={() => setTab('orders')} className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'orders' ? 'bg-white/10 text-white' : 'text-white/40'}`} data-testid="profile-tab-orders">
            <CreditCard size={14} className="inline mr-1" /> Orders
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="px-4">
        {loading ? (
          <div className="flex justify-center py-8"><div className="w-6 h-6 border-2 border-brand border-t-transparent rounded-full animate-spin" /></div>
        ) : tab === 'listings' ? (
          listings.length === 0 ? (
            <div className="text-center py-12 text-white/30">
              <Ticket size={32} className="mx-auto mb-2 opacity-30" />
              <p className="font-heading text-sm">No listings yet</p>
              <button onClick={() => navigate('/sell')} className="mt-3 bg-brand text-black font-bold rounded-full px-6 py-2 text-sm" data-testid="profile-sell-btn">Sell a Ticket</button>
            </div>
          ) : (
            <div className="space-y-2">
              {listings.map(t => (
                <div key={t.id} onClick={() => navigate(`/ticket/${t.id}`)} className="flex items-center gap-3 bg-[#0A0A0A] border border-white/5 rounded-xl p-3 cursor-pointer" data-testid={`listing-${t.id}`}>
                  <div className="w-12 h-12 rounded-lg overflow-hidden flex-shrink-0">
                    {t.images?.[0] ? <img src={t.images[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full bg-surface" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{t.event_name}</p>
                    <p className="text-xs text-white/40">₹{(t.selling_price || 0).toLocaleString()}</p>
                  </div>
                  <span className={`text-xs font-bold px-2 py-1 rounded-full ${t.status === 'active' ? 'bg-brand/20 text-brand' : t.status === 'sold' ? 'bg-trust/20 text-trust' : t.status === 'flagged' ? 'bg-danger/20 text-danger' : 'bg-white/10 text-white/40'}`}>
                    {t.status}
                  </span>
                </div>
              ))}
            </div>
          )
        ) : (
          orders.length === 0 ? (
            <div className="text-center py-12 text-white/30">
              <CreditCard size={32} className="mx-auto mb-2 opacity-30" />
              <p className="font-heading text-sm">No orders yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {orders.map(o => (
                <div key={o.id} className="bg-[#0A0A0A] border border-white/5 rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-white">{o.ticket?.event_name || 'Ticket'}</p>
                      <p className="text-xs text-white/40 font-mono mt-0.5">{o.order_id}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-mono font-bold text-white">₹{(o.total || 0).toLocaleString()}</p>
                      <span className={`text-xs font-bold ${o.status === 'held' ? 'text-yellow-400' : o.status === 'released' ? 'text-brand' : 'text-white/40'}`}>
                        {o.status?.toUpperCase()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>
    </div>
  );
}
