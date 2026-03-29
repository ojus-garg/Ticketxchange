import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, AlertTriangle, Check, X, Users, Ticket, CreditCard, ShieldAlert, Ban, RefreshCw, Loader2 } from 'lucide-react';
import api, { formatError } from '../utils/api';

export default function AdminPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const [stats, setStats] = useState(null);
  const [flagged, setFlagged] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, [tab]); // eslint-disable-line

  const loadData = async () => {
    setLoading(true);
    try {
      if (tab === 'overview') {
        const { data } = await api.get('/api/admin/stats');
        setStats(data);
      } else if (tab === 'flagged') {
        const { data } = await api.get('/api/admin/flagged');
        setFlagged(data.tickets);
      } else if (tab === 'transactions') {
        const { data } = await api.get('/api/admin/transactions');
        setTransactions(data.transactions);
      } else if (tab === 'users') {
        const { data } = await api.get('/api/admin/users');
        setUsers(data.users);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const approveTicket = async (id) => {
    try {
      await api.post(`/api/admin/approve/${id}`);
      loadData();
    } catch (e) { console.error(e); }
  };

  const rejectTicket = async (id) => {
    try {
      await api.post(`/api/admin/reject/${id}`);
      loadData();
    } catch (e) { console.error(e); }
  };

  const banUser = async (id) => {
    try {
      await api.post(`/api/admin/ban/${id}`);
      loadData();
    } catch (e) { console.error(e); }
  };

  const unbanUser = async (id) => {
    try {
      await api.post(`/api/admin/unban/${id}`);
      loadData();
    } catch (e) { console.error(e); }
  };

  const releasePayment = async (orderId) => {
    try {
      await api.post(`/api/payments/release/${orderId}`);
      loadData();
    } catch (e) { console.error(e); }
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: ShieldAlert },
    { id: 'flagged', label: 'Flagged', icon: AlertTriangle },
    { id: 'transactions', label: 'Payments', icon: CreditCard },
    { id: 'users', label: 'Users', icon: Users },
  ];

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="admin-page">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-xl border-b border-white/5 px-4 py-3">
        <div className="flex items-center gap-3 mb-3">
          <button onClick={() => navigate('/profile')} className="text-white/60" data-testid="admin-back-btn"><ChevronLeft size={24} /></button>
          <h1 className="font-heading text-lg font-bold text-white">Admin Panel</h1>
        </div>
        <div className="flex gap-1">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} className={`flex-1 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${tab === t.id ? 'bg-brand text-black' : 'text-white/40'}`} data-testid={`admin-tab-${t.id}`}>
              <t.icon size={12} /> {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-4">
        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <>
            {/* Overview */}
            {tab === 'overview' && stats && (
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: 'Total Users', value: stats.total_users, icon: Users, color: 'text-trust' },
                  { label: 'Total Tickets', value: stats.total_tickets, icon: Ticket, color: 'text-brand' },
                  { label: 'Active Listings', value: stats.active_tickets, icon: RefreshCw, color: 'text-brand' },
                  { label: 'Flagged', value: stats.flagged_tickets, icon: AlertTriangle, color: 'text-danger' },
                  { label: 'Transactions', value: stats.total_transactions, icon: CreditCard, color: 'text-trust' },
                  { label: 'In Escrow', value: `₹${(stats.held_in_escrow || 0).toLocaleString()}`, icon: ShieldAlert, color: 'text-yellow-400' },
                ].map((s, i) => (
                  <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-4" data-testid={`stat-${s.label.toLowerCase().replace(/\s/g, '-')}`}>
                    <s.icon size={18} className={s.color} />
                    <p className="text-2xl font-mono font-bold text-white mt-2">{s.value}</p>
                    <p className="text-xs text-white/40 mt-1">{s.label}</p>
                  </motion.div>
                ))}
              </div>
            )}

            {/* Flagged Tickets */}
            {tab === 'flagged' && (
              <div className="space-y-3">
                {flagged.length === 0 ? (
                  <p className="text-center py-12 text-white/30">No flagged tickets</p>
                ) : flagged.map(t => (
                  <div key={t.id} className="bg-[#0A0A0A] border border-danger/20 rounded-2xl p-4" data-testid={`flagged-${t.id}`}>
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-heading font-bold text-white text-sm">{t.event_name}</h3>
                        <p className="text-xs text-white/40">{t.venue}, {t.city}</p>
                        <p className="text-xs text-white/30 font-mono">₹{(t.selling_price || 0).toLocaleString()}</p>
                      </div>
                      <span className="bg-danger/20 text-danger text-xs font-bold px-2 py-1 rounded-full">FLAGGED</span>
                    </div>
                    {t.fraud_flags && (
                      <div className="mb-3 space-y-1">
                        {t.fraud_flags.map((f, i) => (
                          <div key={i} className="flex items-center gap-1 text-xs text-danger/80"><AlertTriangle size={10} /> {f}</div>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button onClick={() => approveTicket(t.id)} className="flex-1 bg-brand/20 text-brand font-bold rounded-full py-2 text-xs flex items-center justify-center gap-1" data-testid={`approve-${t.id}`}><Check size={14} /> Approve</button>
                      <button onClick={() => rejectTicket(t.id)} className="flex-1 bg-danger/20 text-danger font-bold rounded-full py-2 text-xs flex items-center justify-center gap-1" data-testid={`reject-${t.id}`}><X size={14} /> Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Transactions */}
            {tab === 'transactions' && (
              <div className="space-y-2">
                {transactions.length === 0 ? (
                  <p className="text-center py-12 text-white/30">No transactions yet</p>
                ) : transactions.map(t => (
                  <div key={t.id} className="bg-[#0A0A0A] border border-white/5 rounded-xl p-3" data-testid={`transaction-${t.id}`}>
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-mono text-white/40">{t.order_id}</p>
                        <p className="text-sm font-mono font-bold text-white mt-1">₹{(t.amount || 0).toLocaleString()}</p>
                      </div>
                      <div className="text-right">
                        <span className={`text-xs font-bold ${t.status === 'held' ? 'text-yellow-400' : t.status === 'completed' ? 'text-brand' : 'text-white/40'}`}>{t.status?.toUpperCase()}</span>
                        {t.status === 'held' && (
                          <button onClick={() => releasePayment(t.order_id)} className="block mt-1 text-xs text-brand font-bold" data-testid={`release-${t.order_id}`}>Release</button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Users */}
            {tab === 'users' && (
              <div className="space-y-2">
                {users.map(u => (
                  <div key={u.id} className="bg-[#0A0A0A] border border-white/5 rounded-xl p-3 flex items-center gap-3" data-testid={`user-${u.id}`}>
                    <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white/50 font-bold flex-shrink-0">
                      {(u.name || u.phone || 'U')[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{u.name || u.phone}</p>
                      <p className="text-xs text-white/40 font-mono">{u.phone}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${u.role === 'admin' ? 'bg-brand/20 text-brand' : 'bg-white/5 text-white/40'}`}>{u.role}</span>
                      {u.banned ? (
                        <button onClick={() => unbanUser(u.id)} className="text-xs text-brand font-bold" data-testid={`unban-${u.id}`}>Unban</button>
                      ) : u.role !== 'admin' ? (
                        <button onClick={() => banUser(u.id)} className="text-xs text-danger font-bold" data-testid={`ban-${u.id}`}><Ban size={14} /></button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
