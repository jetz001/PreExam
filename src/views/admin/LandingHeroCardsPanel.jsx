import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  GraduationCap,
  Layers,
  Newspaper,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import adminApi from '../../services/adminApi';

const DEFAULT_BG_PROMPTS = {
  general:
    'Playful soft pastel yellow and warm cream abstract background, cheerful subtle geometric shapes and soft light bokeh, clean modern studio gradient, minimal aesthetic, no text, no people, no watermark',
  scholarship:
    'Hopeful soft sky blue and gentle royal blue abstract background, inspiring subtle light rays and soft glowing horizon, clean modern studio gradient, minimal aesthetic, no text, no people, no watermark',
};

const isScholarshipNews = (item) => {
  if (!item) return false;
  if (item.category === 'ทุนการศึกษา') return true;
  return /ทุนการศึกษา|ทุนรัฐบาล|ทุน\s*UCAS|scholarship|scholar2\.ocsc\.go\.th/i.test(
    `${item.title || ''} ${item.content || ''} ${item.external_link || ''}`
  );
};

export default function LandingHeroCardsPanel({ portraits = [], backgrounds = [] }) {
  const queryClient = useQueryClient();
  const [section, setSection] = useState('general');
  const [newsSearch, setNewsSearch] = useState('');
  const [selectedNewsId, setSelectedNewsId] = useState('');
  const [selectedPortraitUrl, setSelectedPortraitUrl] = useState('');
  const [bgImageUrl, setBgImageUrl] = useState('');
  const [bgPrompt, setBgPrompt] = useState(DEFAULT_BG_PROMPTS.general);
  const [pinOnCreate, setPinOnCreate] = useState(true);
  const [listFilter, setListFilter] = useState('all');

  const { data: allNews = [], isLoading: loadingNews } = useQuery({
    queryKey: ['news'],
    queryFn: adminApi.getNews,
  });

  const { data: heroCards = [], isLoading: loadingCards } = useQuery({
    queryKey: ['landing_hero_cards'],
    queryFn: adminApi.getLandingHeroCards,
  });

  // Sort latest news first, filtered by selected section
  const sortedNewsOptions = useMemo(() => {
    const q = newsSearch.trim().toLowerCase();
    return (allNews || [])
      .filter((item) => item && item.category !== 'งานราชการ')
      .filter((item) => {
        if (section === 'scholarship') return isScholarshipNews(item);
        return !isScholarshipNews(item);
      })
      .filter((item) => {
        if (!q) return true;
        return (
          (item.title || '').toLowerCase().includes(q) ||
          (item.agency || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const tA = new Date(a.published_date || a.created_at || 0).getTime() || 0;
        const tB = new Date(b.published_date || b.created_at || 0).getTime() || 0;
        return tB - tA;
      });
  }, [allNews, section, newsSearch]);

  const activeNews = useMemo(() => {
    if (selectedNewsId) {
      const found = sortedNewsOptions.find((n) => String(n.id) === String(selectedNewsId));
      if (found) return found;
    }
    return sortedNewsOptions[0] || null;
  }, [selectedNewsId, sortedNewsOptions]);

  const activePortraits = useMemo(
    () => (portraits || []).filter((p) => p.is_active !== 0),
    [portraits]
  );

  const previewPortrait =
    selectedPortraitUrl ||
    activePortraits[0]?.image_url ||
    (section === 'scholarship'
      ? '/images/hero/officer-specialist.png'
      : '/images/hero/officer-female-3.png');

  const generateBgMutation = useMutation({
    mutationFn: () =>
      adminApi.generateHeroPortrait({
        prompt: bgPrompt,
        label: section === 'scholarship' ? 'พื้นหลังข่าวทุน AI' : 'พื้นหลังข่าวทั่วไป AI',
        ministry_tag: section,
        asset_type: 'background',
      }),
    onSuccess: (res) => {
      const url = res?.data?.image_url;
      queryClient.invalidateQueries(['hero_portraits']);
      if (url) {
        setBgImageUrl(url);
        toast.success('เจนพื้นหลัง AI & บันทึกเข้าคลังพื้นหลังแล้ว');
      } else {
        toast.error('ไม่ได้รับ URL ภาพพื้นหลัง');
      }
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'เจนภาพพื้นหลังไม่สำเร็จ');
    },
  });

  const deleteBgMutation = useMutation({
    mutationFn: (id) => adminApi.deleteHeroPortrait(id),
    onSuccess: (_, deletedId) => {
      queryClient.invalidateQueries(['hero_portraits']);
      const deleted = backgrounds.find((b) => b.id === deletedId);
      if (deleted && bgImageUrl === deleted.image_url) {
        setBgImageUrl('');
      }
      toast.success('ลบภาพพื้นหลังเรียบร้อย');
    },
    onError: () => toast.error('ลบภาพพื้นหลังไม่สำเร็จ'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      adminApi.createLandingHeroCard({
        section,
        news_id: activeNews?.id,
        portrait_url: previewPortrait,
        bg_image_url: bgImageUrl,
        is_pinned: pinOnCreate,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries(['landing_hero_cards']);
      toast.success('สร้างฮีโร่การ์ดหน้าแรกสำเร็จ');
    },
    onError: (err) => {
      toast.error(err?.response?.data?.message || 'สร้างฮีโร่การ์ดไม่สำเร็จ');
    },
  });

  const togglePinMutation = useMutation({
    mutationFn: (card) =>
      adminApi.updateLandingHeroCard(card.id, {
        is_pinned: card.is_pinned ? 0 : 1,
      }),
    onSuccess: (_, card) => {
      queryClient.invalidateQueries(['landing_hero_cards']);
      toast.success(card.is_pinned ? 'ถอนหมุดการ์ดแล้ว' : 'ปักหมุดการ์ดแล้ว');
    },
    onError: () => toast.error('อัปเดตสถานะปักหมุดไม่สำเร็จ'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => adminApi.deleteLandingHeroCard(id),
    onSuccess: () => {
      queryClient.invalidateQueries(['landing_hero_cards']);
      toast.success('ลบฮีโร่การ์ดแล้ว');
    },
    onError: () => toast.error('ลบฮีโร่การ์ดไม่สำเร็จ'),
  });

  const filteredCards = useMemo(() => {
    if (listFilter === 'all') return heroCards;
    return heroCards.filter((c) => c.section === listFilter);
  }, [heroCards, listFilter]);

  const isScholarship = section === 'scholarship';

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-5 sm:p-6 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
            <Layers size={20} className="text-indigo-600" />
            <span>เจนฮีโร่การ์ดหน้าแรก (Landing Hero Card Generator)</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            สร้างการ์ดซ้อนกันสำหรับเซคชันข่าวทั่วไป (เหลืองสนุก) และข่าวทุน (น้ำเงินความหวัง) พร้อมปักหมุดและเลือกข่าวล่าสุด
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Section Selector */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              1. เลือกเซคชันที่จะวางการ์ด
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setSection('general');
                  setSelectedNewsId('');
                  setBgPrompt(DEFAULT_BG_PROMPTS.general);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  section === 'general'
                    ? 'border-amber-400 bg-amber-50 text-amber-900 shadow-sm ring-2 ring-amber-300/50'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Newspaper size={16} className="text-amber-600" />
                <span>ข่าวทั่วไป (เหลืองสนุก)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSection('scholarship');
                  setSelectedNewsId('');
                  setBgPrompt(DEFAULT_BG_PROMPTS.scholarship);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  section === 'scholarship'
                    ? 'border-sky-400 bg-sky-50 text-sky-900 shadow-sm ring-2 ring-sky-300/50'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <GraduationCap size={16} className="text-sky-600" />
                <span>ข่าวทุน (น้ำเงินความหวัง)</span>
              </button>
            </div>
          </div>

          {/* 2. Latest News Picker */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700">
                2. เลือกข่าวใส่การ์ด (เรียงข่าวล่าสุดไว้บนสุด)
              </label>
              <span className="text-[11px] text-slate-500">
                พบ {sortedNewsOptions.length} ข่าว
              </span>
            </div>

            <div className="relative mb-2">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={newsSearch}
                onChange={(e) => setNewsSearch(e.target.value)}
                placeholder="ค้นหาหัวข้อข่าวล่าสุด..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-900 focus:bg-white focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <select
              value={activeNews?.id || ''}
              onChange={(e) => setSelectedNewsId(e.target.value)}
              disabled={loadingNews || sortedNewsOptions.length === 0}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs sm:text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {sortedNewsOptions.length === 0 ? (
                <option value="">ไม่มีข่าวในหมวดนี้</option>
              ) : (
                sortedNewsOptions.map((n) => {
                  const dateLabel = n.published_date || n.created_at
                    ? new Date(n.published_date || n.created_at).toLocaleDateString('th-TH', {
                        day: 'numeric',
                        month: 'short',
                        year: '2-digit',
                      })
                    : '';
                  return (
                    <option key={n.id} value={n.id}>
                      {dateLabel ? `[${dateLabel}] ` : ''}{n.title}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {/* 3. Hero Portrait Layer Picker */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              3. เลือกรูปฮีโร่ (เลเยอร์บนพื้นหลัง)
            </label>
            <div className="flex items-center gap-2 overflow-x-auto pb-2">
              {activePortraits.map((p) => {
                const isSelected = previewPortrait === p.image_url;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedPortraitUrl(p.image_url)}
                    title={p.label || 'Hero portrait'}
                    className={`relative h-16 w-14 shrink-0 rounded-xl border bg-slate-50 p-1 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-600 ring-2 ring-indigo-500/30 bg-indigo-50/40'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <img
                      src={p.image_url}
                      alt={p.label || 'Hero'}
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3.5 AI Background Layer Generator */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Sparkles size={13} className="text-fuchsia-600" />
                <span>4. เจนภาพพื้นหลัง AI (เลเยอร์หลัง) — มี Prompt ดีฟอลต์ให้พร้อม</span>
              </label>
              <button
                type="button"
                onClick={() => setBgPrompt(DEFAULT_BG_PROMPTS[section] || DEFAULT_BG_PROMPTS.general)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
              >
                <RotateCcw size={11} />
                <span>รีเซ็ตค่าเริ่มต้น</span>
              </button>
            </div>

            <textarea
              rows={2}
              value={bgPrompt}
              onChange={(e) => setBgPrompt(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
              placeholder="Prompt สำหรับเจนภาพพื้นหลัง..."
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={generateBgMutation.isPending || !bgPrompt.trim()}
                onClick={() => generateBgMutation.mutate()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                <Sparkles size={14} />
                <span>{generateBgMutation.isPending ? 'กำลังเจนพื้นหลัง...' : 'เจนพื้นหลัง AI & อัปเข้าคลังอัตโนมัติ'}</span>
              </button>

              {bgImageUrl && (
                <button
                  type="button"
                  onClick={() => setBgImageUrl('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  <X size={12} />
                  <span>ล้างรูปพื้นหลัง (ใช้สี Gradient เดิม)</span>
                </button>
              )}
            </div>

            {/* Hero Background Library */}
            <div className="pt-2 border-t border-slate-200/70">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-slate-700">
                  คลังภาพพื้นหลังฮีโร่ (Hero Backgrounds: {backgrounds.length} รูป) — คลิกเพื่อเลือกใช้
                </span>
              </div>
              {backgrounds.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 py-3 text-center text-[11px] text-slate-500">
                  ยังไม่มีภาพพื้นหลังในคลัง กดปุ่ม &quot;เจนพื้นหลัง AI &amp; อัปเข้าคลังอัตโนมัติ&quot; เพื่อสร้างรูปแรกได้เลย
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-48 overflow-y-auto pr-1">
                  {backgrounds.map((bg) => {
                    const isSelected = bgImageUrl === bg.image_url;
                    const isSchBg = bg.ministry_tag === 'scholarship';
                    return (
                      <div
                        key={bg.id}
                        className={`group relative rounded-xl border bg-white p-1 transition-all ${
                          isSelected
                            ? 'border-indigo-600 ring-2 ring-indigo-500/30'
                            : 'border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setBgImageUrl(bg.image_url)}
                          className="block w-full text-left cursor-pointer"
                          title={bg.label || 'คลิกเพื่อเลือกใช้พื้นหลังนี้'}
                        >
                          <img
                            src={bg.image_url}
                            alt={bg.label || 'Hero background'}
                            className="h-16 w-full rounded-lg object-cover"
                          />
                          <div className="mt-1 flex items-center justify-between gap-1 px-0.5">
                            <span
                              className={`truncate text-[10px] font-bold ${
                                isSchBg ? 'text-sky-700' : 'text-amber-700'
                              }`}
                            >
                              {isSchBg ? 'ข่าวทุน' : 'ข่าวทั่วไป'}
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm('ต้องการลบภาพพื้นหลังนี้ใช่ไหม?')) {
                              deleteBgMutation.mutate(bg.id);
                            }
                          }}
                          title="ลบภาพพื้นหลัง"
                          className="absolute top-1.5 right-1.5 rounded-md bg-black/60 p-1 text-white opacity-0 group-hover:opacity-100 hover:bg-rose-600 transition-opacity cursor-pointer"
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* 4. Pin & Create */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pinOnCreate}
                onChange={(e) => setPinOnCreate(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>ปักหมุดไว้ลำดับแรกบนหน้า Landing (Pin)</span>
            </label>

            <button
              type="button"
              disabled={!activeNews || createMutation.isPending}
              onClick={() => createMutation.mutate()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-indigo-500/20 hover:brightness-105 disabled:opacity-60 cursor-pointer"
            >
              <Plus size={16} />
              <span>{createMutation.isPending ? 'กำลังสร้าง...' : 'สร้างฮีโร่การ์ด'}</span>
            </button>
          </div>
        </div>

        {/* Live Layered Preview Column */}
        <div className="lg:col-span-5">
          <div className="text-xs font-bold text-slate-600 mb-1.5 flex items-center gap-1.5">
            <Sparkles size={14} className="text-amber-500" />
            <span>ตัวอย่างการ์ดซ้อนเลเยอร์ (Live Preview)</span>
          </div>

          <div className="relative pb-4">
            <div
              aria-hidden="true"
              className={`absolute inset-x-3 top-2.5 bottom-0 rounded-2xl border ${
                isScholarship
                  ? 'bg-sky-100/80 border-sky-200'
                  : 'bg-amber-100/80 border-amber-200'
              }`}
            />
            <div
              className={`relative z-10 overflow-hidden rounded-2xl border p-4 shadow-md ${
                isScholarship
                  ? 'bg-gradient-to-br from-sky-100 via-blue-50 to-indigo-100 border-sky-300'
                  : 'bg-gradient-to-br from-yellow-100 via-amber-50 to-orange-100 border-amber-300'
              }`}
            >
              {bgImageUrl && (
                <>
                  <img
                    src={bgImageUrl}
                    alt="Background layer preview"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                  <div
                    aria-hidden="true"
                    className={`absolute inset-0 ${
                      isScholarship
                        ? 'bg-gradient-to-r from-sky-50/90 via-blue-50/75 to-sky-100/35'
                        : 'bg-gradient-to-r from-yellow-50/90 via-amber-50/75 to-amber-100/35'
                    }`}
                  />
                </>
              )}
              <div className="relative z-10 flex items-center justify-between gap-2 mb-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isScholarship ? 'bg-blue-600 text-white' : 'bg-amber-500 text-white'
                  }`}
                >
                  {isScholarship ? 'ข่าวทุนการศึกษา' : 'ข่าวทั่วไป'}
                </span>
                {pinOnCreate && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    <Pin size={10} />
                    <span>Pinned</span>
                  </span>
                )}
              </div>

              <div className="relative z-10 grid grid-cols-12 items-center gap-3">
                <div className="col-span-8 space-y-1.5">
                  <div className="text-sm font-black text-slate-900 line-clamp-2 leading-snug">
                    {activeNews?.title || 'เลือกข่าวเพื่อดูตัวอย่าง'}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-600 truncate">
                    {activeNews?.agency || 'สำนักงาน ก.พ.'}
                  </div>
                </div>
                <div className="col-span-4 flex justify-center">
                  <img
                    src={previewPortrait}
                    alt="Hero layer preview"
                    className="h-28 w-auto object-contain mix-blend-multiply drop-shadow"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Created Hero Cards List with Pin / Unpin */}
      <div className="border-t border-slate-100 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h4 className="text-sm font-extrabold text-slate-800">
            การ์ดที่สร้างไว้ ({heroCards.length} ใบ)
          </h4>
          <div className="inline-flex items-center gap-1 rounded-xl bg-slate-100 p-1">
            {[
              { key: 'all', label: 'ทั้งหมด' },
              { key: 'general', label: 'ข่าวทั่วไป' },
              { key: 'scholarship', label: 'ข่าวทุน' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setListFilter(tab.key)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  listFilter === tab.key
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loadingCards ? (
          <div className="text-xs text-slate-500 py-4">กำลังโหลดรายการการ์ด...</div>
        ) : filteredCards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-500">
            ยังไม่มีการ์ดที่สร้างไว้ — เลือกข่าวด้านบนแล้วกด &quot;สร้างฮีโร่การ์ด&quot; ได้เลย (ระหว่างนี้หน้าแรกจะแสดงข่าวล่าสุดอัตโนมัติ)
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredCards.map((card) => {
              const cardIsSch = card.section === 'scholarship';
              return (
                <div
                  key={card.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                    cardIsSch
                      ? 'bg-sky-50/70 border-sky-200/80'
                      : 'bg-amber-50/70 border-amber-200/80'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={
                        card.portrait_url ||
                        (cardIsSch
                          ? '/images/hero/officer-specialist.png'
                          : '/images/hero/officer-female-3.png')
                      }
                      alt="Hero"
                      className="h-14 w-12 shrink-0 rounded-lg bg-white/80 object-contain p-0.5 mix-blend-multiply border border-white"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            cardIsSch
                              ? 'bg-blue-600 text-white'
                              : 'bg-amber-500 text-white'
                          }`}
                        >
                          {cardIsSch ? 'ข่าวทุน' : 'ข่าวทั่วไป'}
                        </span>
                        {card.is_pinned ? (
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                            <Pin size={9} />
                            Pinned
                          </span>
                        ) : null}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                        {card.news_title || '(ไม่พบข้อมูลข่าว)'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {card.news_agency || 'สำนักงาน ก.พ.'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => togglePinMutation.mutate(card)}
                      title={card.is_pinned ? 'ถอนหมุด (Unpin)' : 'ปักหมุด (Pin)'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        card.is_pinned
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                          : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {card.is_pinned ? <PinOff size={13} /> : <Pin size={13} />}
                      <span className="hidden sm:inline">{card.is_pinned ? 'Unpin' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm('ลบฮีโร่การ์ดนี้ใช่ไหม?')) {
                          deleteMutation.mutate(card.id);
                        }
                      }}
                      title="ลบการ์ด"
                      className="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
