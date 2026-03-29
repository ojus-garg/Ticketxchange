import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Upload, Camera, X, Loader2, Check, AlertTriangle } from 'lucide-react';
import api, { formatError } from '../utils/api';
import { useAuth } from '../contexts/AuthContext';

const CATEGORIES = [
  { id: 'concert', name: 'Concert' },
  { id: 'sports', name: 'Sports' },
  { id: 'festival', name: 'Festival' },
  { id: 'comedy', name: 'Comedy' },
  { id: 'theatre', name: 'Theatre' },
  { id: 'conference', name: 'Conference' },
  { id: 'other', name: 'Other' },
];

export default function SellPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [step, setStep] = useState(1);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [cities, setCities] = useState([]);
  const [fraudResult, setFraudResult] = useState(null);

  const [form, setForm] = useState({
    event_name: '',
    event_date: '',
    venue: '',
    city: '',
    seat_details: '',
    original_price: '',
    selling_price: '',
    selling_type: 'fixed',
    description: '',
    category: 'concert',
    images: [],
  });

  useEffect(() => {
    api.get('/api/cities').then(r => setCities(r.data.cities)).catch(() => {});
  }, []);

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await api.post('/api/upload/ticket-image', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setForm(f => ({ ...f, images: [...f.images, data.url] }));
    } catch (e) {
      setError('Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const removeImage = (idx) => {
    setForm(f => ({ ...f, images: f.images.filter((_, i) => i !== idx) }));
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    setError('');
    try {
      const payload = {
        ...form,
        original_price: parseFloat(form.original_price) || 0,
        selling_price: parseFloat(form.selling_price) || 0,
      };
      const { data } = await api.post('/api/tickets', payload);
      setFraudResult(data.fraud_check);
      setStep(4);
    } catch (e) {
      setError(formatError(e.response?.data?.detail));
    } finally {
      setSubmitting(false);
    }
  };

  const updateField = (key, val) => setForm(f => ({ ...f, [key]: val }));

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="sell-page">
      {/* Header */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-xl border-b border-white/5 px-4 py-3 flex items-center gap-3">
        <button onClick={() => step > 1 ? setStep(step - 1) : navigate(-1)} className="text-white/60" data-testid="sell-back-btn">
          <ChevronLeft size={24} />
        </button>
        <div className="flex-1">
          <h1 className="font-heading text-lg font-bold text-white">Sell Ticket</h1>
          <p className="text-xs text-white/40">Step {Math.min(step, 3)} of 3</p>
        </div>
        {/* Progress */}
        <div className="flex gap-1">
          {[1,2,3].map(s => (
            <div key={s} className={`w-8 h-1 rounded-full ${step >= s ? 'bg-brand' : 'bg-white/10'}`} />
          ))}
        </div>
      </div>

      <div className="px-4 pt-4">
        {/* Step 1: Images & Basic Info */}
        {step === 1 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
            {/* Image upload */}
            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Ticket Images</label>
              <div className="flex gap-3 overflow-x-auto hide-scrollbar">
                {form.images.map((img, i) => (
                  <div key={i} className="relative w-24 h-24 rounded-xl overflow-hidden flex-shrink-0 border border-white/10">
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    <button onClick={() => removeImage(i)} className="absolute top-1 right-1 w-5 h-5 bg-black/80 rounded-full flex items-center justify-center"><X size={10} className="text-white" /></button>
                  </div>
                ))}
                <label className="w-24 h-24 rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center cursor-pointer flex-shrink-0 hover:border-brand transition-colors" data-testid="upload-image-btn">
                  {uploading ? <Loader2 size={20} className="text-brand animate-spin" /> : <><Camera size={20} className="text-white/30" /><span className="text-[10px] text-white/30 mt-1">Upload</span></>}
                  <input type="file" accept="image/*,application/pdf" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Event Name</label>
              <input data-testid="sell-event-name" value={form.event_name} onChange={e => updateField('event_name', e.target.value)} placeholder="e.g. Coldplay World Tour" className="w-full bg-transparent border-b-2 border-white/20 py-3 text-lg text-white placeholder-white/30 focus:border-brand focus:outline-none" />
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Category</label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map(c => (
                  <button key={c.id} onClick={() => updateField('category', c.id)} className={`px-4 py-2 rounded-full text-sm font-semibold border transition-colors ${form.category === c.id ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`} data-testid={`sell-category-${c.id}`}>
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Event Date</label>
              <input data-testid="sell-event-date" type="datetime-local" value={form.event_date} onChange={e => updateField('event_date', e.target.value)} className="w-full bg-transparent border-b-2 border-white/20 py-3 text-lg text-white focus:border-brand focus:outline-none" />
            </div>

            <button onClick={() => setStep(2)} disabled={!form.event_name || !form.event_date} className="w-full bg-brand text-black font-bold rounded-full py-4 text-base mt-4 disabled:opacity-40 active:scale-[0.98]" data-testid="sell-next-step1">
              Continue
            </button>
          </motion.div>
        )}

        {/* Step 2: Venue & Pricing */}
        {step === 2 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-5">
            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Venue</label>
              <input data-testid="sell-venue" value={form.venue} onChange={e => updateField('venue', e.target.value)} placeholder="e.g. DY Patil Stadium" className="w-full bg-transparent border-b-2 border-white/20 py-3 text-lg text-white placeholder-white/30 focus:border-brand focus:outline-none" />
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">City</label>
              <div className="flex flex-wrap gap-2">
                {cities.map(c => (
                  <button key={c} onClick={() => updateField('city', c)} className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${form.city === c ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`}>{c}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Seat Details</label>
              <input data-testid="sell-seat-details" value={form.seat_details} onChange={e => updateField('seat_details', e.target.value)} placeholder="e.g. Block A, Row 5" className="w-full bg-transparent border-b-2 border-white/20 py-3 text-lg text-white placeholder-white/30 focus:border-brand focus:outline-none" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Face Value</label>
                <div className="flex items-center border-b-2 border-white/20 py-3 focus-within:border-brand">
                  <span className="text-white/40 font-mono mr-1">₹</span>
                  <input data-testid="sell-original-price" type="number" value={form.original_price} onChange={e => updateField('original_price', e.target.value)} placeholder="0" className="flex-1 bg-transparent text-lg font-mono text-white focus:outline-none" />
                </div>
              </div>
              <div>
                <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Your Price</label>
                <div className="flex items-center border-b-2 border-white/20 py-3 focus-within:border-brand">
                  <span className="text-white/40 font-mono mr-1">₹</span>
                  <input data-testid="sell-selling-price" type="number" value={form.selling_price} onChange={e => updateField('selling_price', e.target.value)} placeholder="0" className="flex-1 bg-transparent text-lg font-mono text-white focus:outline-none" />
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Selling Type</label>
              <div className="grid grid-cols-2 gap-3">
                <button onClick={() => updateField('selling_type', 'fixed')} className={`p-4 rounded-2xl border text-center transition-colors ${form.selling_type === 'fixed' ? 'bg-brand/10 border-brand text-brand' : 'bg-white/5 border-white/10 text-white/60'}`} data-testid="sell-type-fixed">
                  <p className="font-bold text-sm">Fixed Price</p>
                  <p className="text-xs mt-1 opacity-60">Set your price</p>
                </button>
                <button onClick={() => updateField('selling_type', 'auction')} className={`p-4 rounded-2xl border text-center transition-colors ${form.selling_type === 'auction' ? 'bg-danger/10 border-danger text-danger' : 'bg-white/5 border-white/10 text-white/60'}`} data-testid="sell-type-auction">
                  <p className="font-bold text-sm">Auction</p>
                  <p className="text-xs mt-1 opacity-60">Highest bid wins</p>
                </button>
              </div>
            </div>

            <button onClick={() => setStep(3)} disabled={!form.venue || !form.city || !form.selling_price} className="w-full bg-brand text-black font-bold rounded-full py-4 text-base mt-4 disabled:opacity-40 active:scale-[0.98]" data-testid="sell-next-step2">
              Continue
            </button>
          </motion.div>
        )}

        {/* Step 3: Review & Submit */}
        {step === 3 && (
          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
            <h2 className="font-heading text-xl font-bold text-white">Review Listing</h2>

            <div className="bg-[#0A0A0A] border border-white/10 rounded-2xl p-4 space-y-3">
              {form.images.length > 0 && (
                <img src={form.images[0]} alt="" className="w-full aspect-video object-cover rounded-xl" />
              )}
              <div>
                <p className="text-xs text-brand font-bold uppercase">{form.category}</p>
                <h3 className="font-heading text-lg font-bold text-white">{form.event_name}</h3>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-white/40 text-xs">Venue</p><p className="text-white font-medium">{form.venue}</p></div>
                <div><p className="text-white/40 text-xs">City</p><p className="text-white font-medium">{form.city}</p></div>
                <div><p className="text-white/40 text-xs">Date</p><p className="text-white font-medium">{form.event_date ? new Date(form.event_date).toLocaleDateString() : '-'}</p></div>
                <div><p className="text-white/40 text-xs">Seat</p><p className="text-white font-medium">{form.seat_details || '-'}</p></div>
              </div>
              <div className="border-t border-white/10 pt-3 flex items-center justify-between">
                <div>
                  <p className="text-xs text-white/40">Your Price</p>
                  <p className="text-2xl font-mono font-bold text-brand">₹{parseFloat(form.selling_price || 0).toLocaleString()}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${form.selling_type === 'auction' ? 'bg-danger/20 text-danger' : 'bg-brand/20 text-brand'}`}>
                  {form.selling_type === 'auction' ? 'AUCTION' : 'FIXED PRICE'}
                </span>
              </div>
            </div>

            <div>
              <label className="text-xs font-mono text-white/40 uppercase tracking-wider block mb-2">Description (optional)</label>
              <textarea data-testid="sell-description" value={form.description} onChange={e => updateField('description', e.target.value)} placeholder="Add details about your ticket..." rows={3} className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm text-white placeholder-white/30 focus:border-brand focus:outline-none resize-none" />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-danger text-sm bg-danger/10 border border-danger/20 rounded-xl p-3">
                <AlertTriangle size={16} /> {error}
              </div>
            )}

            <button onClick={handleSubmit} disabled={submitting} className="w-full bg-brand text-black font-bold rounded-full py-4 text-base flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-50" data-testid="sell-submit-btn">
              {submitting ? <Loader2 size={20} className="animate-spin" /> : <><Upload size={18} /> List Ticket</>}
            </button>
          </motion.div>
        )}

        {/* Step 4: Success */}
        {step === 4 && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-12">
            <div className="w-20 h-20 rounded-full bg-brand/20 flex items-center justify-center mx-auto mb-4">
              <Check size={40} className="text-brand" />
            </div>
            <h2 className="font-heading text-2xl font-black text-white">Listed!</h2>
            <p className="text-white/50 mt-2">Your ticket is now live on TicketxChange</p>

            {fraudResult?.flagged && (
              <div className="mt-4 bg-danger/10 border border-danger/20 rounded-xl p-3 text-left">
                <div className="flex items-center gap-2 text-danger text-sm font-bold mb-1"><AlertTriangle size={14} /> Under Review</div>
                <p className="text-xs text-white/50">Your listing is being reviewed by our team for security.</p>
              </div>
            )}

            <div className="flex gap-3 mt-8">
              <button onClick={() => navigate('/')} className="flex-1 bg-white/5 border border-white/10 text-white font-semibold rounded-full py-3 text-sm">Home</button>
              <button onClick={() => navigate('/profile')} className="flex-1 bg-brand text-black font-bold rounded-full py-3 text-sm">My Listings</button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
