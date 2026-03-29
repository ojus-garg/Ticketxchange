import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Search, SlidersHorizontal, X, ChevronDown, MapPin, Clock, Music, Trophy, Flame, Laugh, Sparkles } from 'lucide-react';
import api from '../utils/api';

const CATEGORY_ICONS = {
  concert: Music, sports: Trophy, festival: Flame, comedy: Laugh,
  theatre: Sparkles, conference: Sparkles, other: Sparkles,
};

export default function SearchPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') || '');
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [categories, setCategories] = useState([]);
  const [cities, setCities] = useState([]);
  const [filters, setFilters] = useState({
    city: params.get('city') || '',
    category: params.get('category') || '',
    min_price: '',
    max_price: '',
    selling_type: '',
    sort: params.get('sort') || 'newest',
  });
  const [total, setTotal] = useState(0);

  useEffect(() => {
    api.get('/api/categories').then(r => setCategories(r.data.categories)).catch(() => {});
    api.get('/api/cities').then(r => setCities(r.data.cities)).catch(() => {});
  }, []);

  useEffect(() => {
    searchTickets();
  }, []); // eslint-disable-line

  const searchTickets = async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (query) p.set('search', query);
      if (filters.city) p.set('city', filters.city);
      if (filters.category) p.set('category', filters.category);
      if (filters.min_price) p.set('min_price', filters.min_price);
      if (filters.max_price) p.set('max_price', filters.max_price);
      if (filters.selling_type) p.set('selling_type', filters.selling_type);
      p.set('sort', filters.sort);

      const { data } = await api.get(`/api/tickets?${p.toString()}`);
      setTickets(data.tickets);
      setTotal(data.total);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto hide-scrollbar bg-black pb-24" data-testid="search-page">
      {/* Search header */}
      <div className="sticky top-0 z-30 bg-black/90 backdrop-blur-xl border-b border-white/5 px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-3 py-2.5">
            <Search size={18} className="text-white/30" />
            <input
              data-testid="search-input"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchTickets()}
              placeholder="Search events..."
              className="flex-1 bg-transparent text-white text-sm placeholder-white/30 focus:outline-none font-body"
              autoFocus
            />
            {query && <button onClick={() => { setQuery(''); }} className="text-white/40"><X size={16} /></button>}
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`p-2.5 rounded-xl border transition-colors ${showFilters ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`}
            data-testid="filter-toggle-btn"
          >
            <SlidersHorizontal size={18} />
          </button>
        </div>

        {/* Filters panel */}
        {showFilters && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="mt-3 space-y-3 overflow-hidden">
            {/* City */}
            <div className="flex gap-2 overflow-x-auto hide-scrollbar">
              <button onClick={() => setFilters(f => ({...f, city: ''}))} className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${!filters.city ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`}>All Cities</button>
              {cities.map(c => (
                <button key={c} onClick={() => setFilters(f => ({...f, city: c}))} className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${filters.city === c ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`} data-testid={`filter-city-${c}`}>{c}</button>
              ))}
            </div>
            {/* Category */}
            <div className="flex gap-2 overflow-x-auto hide-scrollbar">
              <button onClick={() => setFilters(f => ({...f, category: ''}))} className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${!filters.category ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`}>All Types</button>
              {categories.map(cat => (
                <button key={cat.id} onClick={() => setFilters(f => ({...f, category: cat.id}))} className={`flex-shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border ${filters.category === cat.id ? 'bg-brand text-black border-brand' : 'bg-white/5 text-white/60 border-white/10'}`}>{cat.name}</button>
              ))}
            </div>
            {/* Sort + Type */}
            <div className="flex gap-2">
              <select value={filters.sort} onChange={e => setFilters(f => ({...f, sort: e.target.value}))} className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs font-medium focus:outline-none" data-testid="sort-select">
                <option value="newest">Newest</option>
                <option value="price_low">Price: Low</option>
                <option value="price_high">Price: High</option>
                <option value="popular">Popular</option>
              </select>
              <select value={filters.selling_type} onChange={e => setFilters(f => ({...f, selling_type: e.target.value}))} className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-white text-xs font-medium focus:outline-none" data-testid="type-select">
                <option value="">All Types</option>
                <option value="fixed">Fixed Price</option>
                <option value="auction">Auction</option>
              </select>
            </div>
            <button onClick={searchTickets} className="w-full bg-brand text-black font-bold rounded-full py-2.5 text-sm active:scale-[0.98]" data-testid="apply-filters-btn">
              Apply Filters
            </button>
          </motion.div>
        )}
      </div>

      {/* Results */}
      <div className="px-4 pt-3">
        <p className="text-white/40 text-xs font-mono mb-3">{total} RESULTS</p>
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((t, i) => {
              const Icon = CATEGORY_ICONS[t.category] || Sparkles;
              return (
                <motion.div
                  key={t.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.03 }}
                  onClick={() => navigate(`/ticket/${t.id}`)}
                  className="flex gap-3 bg-[#0A0A0A] border border-white/10 rounded-xl p-3 cursor-pointer active:scale-[0.99] transition-transform"
                  data-testid={`search-result-${t.id}`}
                >
                  <div className="w-20 h-20 rounded-lg overflow-hidden flex-shrink-0">
                    {t.images?.[0] ? (
                      <img src={t.images[0]} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-surface flex items-center justify-center"><Icon size={24} className="text-white/20" /></div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1 mb-1">
                      <Icon size={10} className="text-brand" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-brand">{t.category}</span>
                    </div>
                    <h3 className="font-heading font-bold text-sm text-white truncate">{t.event_name}</h3>
                    <p className="text-white/40 text-xs flex items-center gap-1 mt-0.5"><MapPin size={10} />{t.city}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <span className="font-mono text-sm font-bold text-white">₹{(t.selling_price || 0).toLocaleString()}</span>
                      {t.selling_type === 'auction' && <span className="text-danger text-[10px] font-bold">AUCTION</span>}
                    </div>
                  </div>
                </motion.div>
              );
            })}
            {tickets.length === 0 && !loading && (
              <div className="text-center py-16 text-white/30">
                <Search size={40} className="mx-auto mb-3 opacity-30" />
                <p className="font-heading text-lg font-bold">No results found</p>
                <p className="text-sm mt-1">Try adjusting your filters</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
