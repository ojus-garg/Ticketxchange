import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Send, Tag, Loader2 } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

export default function ChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const ticketId = params.get('ticket');
  const sellerId = params.get('seller');

  const [conversations, setConversations] = useState([]);
  const [activeConvo, setActiveConvo] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offerMode, setOfferMode] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const messagesEndRef = useRef(null);
  const wsRef = useRef(null);

  // Load conversations
  useEffect(() => {
    loadConversations();
    // WebSocket
    if (user) {
      const wsUrl = (process.env.REACT_APP_BACKEND_URL || '').replace('https://', 'wss://').replace('http://', 'ws://');
      const ws = new WebSocket(`${wsUrl}/api/ws/chat/${user.id}`);
      ws.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'new_message' && data.conversation_id === activeConvo) {
          setMessages(prev => [...prev, data.message]);
        }
        loadConversations();
      };
      wsRef.current = ws;
      return () => ws.close();
    }
  }, [user]); // eslint-disable-line

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadConversations = async () => {
    try {
      const { data } = await api.get('/api/chat/conversations');
      setConversations(data.conversations);

      // Auto-open if ticket param
      if (ticketId && sellerId && data.conversations.length > 0) {
        const existing = data.conversations.find(c => c.ticket_id === ticketId);
        if (existing) {
          setActiveConvo(existing.id);
          loadMessages(existing.id);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const loadMessages = async (convoId) => {
    try {
      const { data } = await api.get(`/api/chat/messages/${convoId}`);
      setMessages(data.messages);
    } catch (e) {
      console.error(e);
    }
  };

  const openConversation = (convo) => {
    setActiveConvo(convo.id);
    loadMessages(convo.id);
  };

  const sendMessage = async () => {
    if (!input.trim() && !offerAmount) return;
    setSending(true);
    try {
      const receiverId = sellerId || conversations.find(c => c.id === activeConvo)?.other_user?.id;
      const tId = ticketId || conversations.find(c => c.id === activeConvo)?.ticket_id;
      if (!receiverId || !tId) return;

      const payload = {
        receiver_id: receiverId,
        ticket_id: tId,
        content: offerMode ? `Offer: ₹${offerAmount}` : input,
        message_type: offerMode ? 'offer' : 'text',
        offer_amount: offerMode ? parseFloat(offerAmount) : null,
      };

      const { data } = await api.post('/api/chat/send', payload);
      setMessages(prev => [...prev, data.message]);
      setInput('');
      setOfferAmount('');
      setOfferMode(false);

      // Reload conversations to get the new one if first message
      if (!activeConvo) {
        await loadConversations();
        if (data.message.conversation_id) {
          setActiveConvo(data.message.conversation_id);
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  // Conversation list view
  if (!activeConvo && !ticketId) {
    return (
      <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="chat-list-page">
        <div className="px-4 pt-6 pb-4">
          <h1 className="font-heading text-2xl font-black tracking-tight text-white">Messages</h1>
        </div>
        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" /></div>
        ) : conversations.length === 0 ? (
          <div className="text-center py-16 text-white/30">
            <p className="font-heading text-lg">No conversations yet</p>
            <p className="text-sm mt-1">Start chatting with a seller</p>
          </div>
        ) : (
          <div className="space-y-1 px-4">
            {conversations.map(c => (
              <div key={c.id} onClick={() => openConversation(c)} className="flex items-center gap-3 bg-[#0A0A0A] border border-white/5 rounded-xl p-3 cursor-pointer active:bg-white/5 transition-colors" data-testid={`conversation-${c.id}`}>
                <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-white/50 font-bold text-lg flex-shrink-0">
                  {(c.other_user?.name || 'U')[0].toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-white text-sm truncate">{c.other_user?.name || 'User'}</p>
                    {c.unread_count > 0 && (
                      <span className="w-5 h-5 rounded-full bg-brand text-black text-[10px] font-bold flex items-center justify-center">{c.unread_count}</span>
                    )}
                  </div>
                  <p className="text-white/40 text-xs truncate mt-0.5">{c.ticket?.event_name || 'Ticket'}</p>
                  <p className="text-white/30 text-xs truncate">{c.last_message}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Chat view
  return (
    <div className="h-full flex flex-col bg-black" data-testid="chat-page">
      {/* Header */}
      <div className="flex-shrink-0 bg-black/90 backdrop-blur-xl border-b border-white/5 px-4 py-3 flex items-center gap-3">
        <button onClick={() => { setActiveConvo(null); navigate('/chat'); }} className="text-white/60" data-testid="chat-back-btn">
          <ChevronLeft size={24} />
        </button>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-white text-sm truncate">
            {conversations.find(c => c.id === activeConvo)?.other_user?.name || 'Seller'}
          </p>
          <p className="text-white/40 text-xs truncate">
            {conversations.find(c => c.id === activeConvo)?.ticket?.event_name || 'Ticket'}
          </p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto hide-scrollbar px-4 py-3 space-y-2">
        {messages.map((m, i) => {
          const isOwn = m.sender_id === user?.id;
          const isOffer = m.message_type === 'offer';
          const isSystem = m.message_type === 'system';

          if (isSystem) {
            return (
              <div key={m.id || i} className="text-center py-2">
                <span className="text-white/30 text-xs bg-white/5 px-3 py-1 rounded-full">{m.content}</span>
              </div>
            );
          }

          return (
            <motion.div key={m.id || i} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${isOffer ? 'bg-brand/20 border border-brand/30' : isOwn ? 'bg-white/10' : 'bg-[#0A0A0A] border border-white/10'}`}>
                {isOffer && <div className="flex items-center gap-1 text-brand text-xs font-bold mb-1"><Tag size={10} /> OFFER</div>}
                <p className={`text-sm ${isOffer ? 'text-brand font-bold font-mono text-lg' : 'text-white'}`}>{m.content}</p>
                <p className="text-[10px] text-white/30 mt-1">{new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </motion.div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="flex-shrink-0 border-t border-white/5 bg-black/90 backdrop-blur-xl px-4 py-3 safe-bottom">
        {offerMode ? (
          <div className="flex gap-2">
            <div className="flex-1 flex items-center bg-white/5 border border-brand/30 rounded-full px-4">
              <span className="text-brand font-mono mr-1">₹</span>
              <input data-testid="chat-offer-input" type="number" value={offerAmount} onChange={e => setOfferAmount(e.target.value)} placeholder="Your offer" className="flex-1 bg-transparent text-white font-mono focus:outline-none py-2.5" autoFocus />
            </div>
            <button onClick={() => setOfferMode(false)} className="px-3 text-white/40 text-xs">Cancel</button>
            <button onClick={sendMessage} disabled={!offerAmount || sending} className="w-10 h-10 rounded-full bg-brand flex items-center justify-center disabled:opacity-40" data-testid="chat-send-offer-btn">
              <Send size={16} className="text-black" />
            </button>
          </div>
        ) : (
          <div className="flex gap-2 items-center">
            <button onClick={() => setOfferMode(true)} className="w-10 h-10 rounded-full bg-brand/10 border border-brand/20 flex items-center justify-center flex-shrink-0" data-testid="chat-offer-mode-btn">
              <Tag size={16} className="text-brand" />
            </button>
            <div className="flex-1 flex items-center bg-white/5 border border-white/10 rounded-full px-4">
              <input data-testid="chat-message-input" value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && sendMessage()} placeholder="Type a message..." className="flex-1 bg-transparent text-white text-sm focus:outline-none py-2.5" />
            </div>
            <button onClick={sendMessage} disabled={!input.trim() || sending} className="w-10 h-10 rounded-full bg-brand flex items-center justify-center disabled:opacity-40" data-testid="chat-send-btn">
              {sending ? <Loader2 size={16} className="text-black animate-spin" /> : <Send size={16} className="text-black" />}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
