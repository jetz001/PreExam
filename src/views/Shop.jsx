import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Check,
  Crown,
  Package,
  ShieldCheck,
  ShoppingBag,
} from 'lucide-react';
import HomeNavbar from '../components/HomeNavbar';
import publicService from '../services/publicService';
import { OFFICIAL_PRODUCTS, SHOP_CATEGORIES } from '../data/officialProducts';

function ProductVisual({ image, title, iconType, glowColor }) {
  if (image) {
    return (
      <div className="relative h-48 w-full overflow-hidden rounded-2xl border border-white/15 bg-black/25">
        <img
          src={image}
          alt={title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  const IconComp =
    iconType === 'crown' ? Crown : iconType === 'kit' ? Package : BookOpenCheck;

  return (
    <div className="relative flex h-48 w-full items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/25">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-36 w-36 rounded-full blur-2xl"
        style={{ background: glowColor }}
      />
      <div className="relative flex h-24 w-24 items-center justify-center rounded-3xl border border-white/30 bg-white/15 text-amber-300 shadow-[0_16px_40px_rgba(0,0,0,0.35)] backdrop-blur-md transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3">
        <IconComp size={46} strokeWidth={2.1} />
      </div>
    </div>
  );
}

export default function Shop() {
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredProducts = useMemo(() => {
    if (selectedCategory === 'all') return OFFICIAL_PRODUCTS;
    return OFFICIAL_PRODUCTS.filter((p) => p.category === selectedCategory);
  }, [selectedCategory]);

  return (
    <div
      style={{
        minHeight: '100vh',
        background:
          'radial-gradient(circle at top center, #5b21b6 0%, #46178f 45%, #1e0b4b 100%)',
        fontFamily: "'Sarabun', 'Nunito', sans-serif",
      }}
      className="relative overflow-x-hidden pb-20"
    >
      <HomeNavbar />

      <div className="mx-auto max-w-6xl px-4 pt-28 sm:px-6 lg:px-8">
        {/* Hero Header */}
        <div className="mb-10 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-300/35 bg-amber-400/15 px-4 py-1.5 text-sm font-extrabold text-amber-300">
            <ShoppingBag size={16} />
            <span>PreExam Official Store</span>
          </div>

          <h1
            className="m-0 font-black text-white tracking-tight"
            style={{
              fontSize: 'clamp(2.25rem, 5vw, 3.5rem)',
              fontFamily: "'Nunito','Sarabun',sans-serif",
            }}
          >
            ร้านค้า Official
          </h1>

          <p className="mx-auto mt-3 max-w-2xl text-base sm:text-lg font-semibold text-white/80">
            รวม E-Book สรุปเนื้อหา แพ็กเกจพรีเมียม และชุดเตรียมสอบลิขสิทธิ์แท้จาก PreExam
          </p>

          {/* Category Filter Pills */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            {SHOP_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-full px-5 py-2.5 text-sm sm:text-base font-extrabold transition-all cursor-pointer ${
                    active
                      ? 'bg-white text-[#1a0533] shadow-lg scale-105'
                      : 'border border-white/25 bg-white/10 text-white/85 hover:bg-white/20'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Grid */}
        <div
          className={`grid gap-6 ${
            filteredProducts.length <= 2
              ? 'mx-auto max-w-4xl grid-cols-1 md:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-3'
          }`}
        >
          {filteredProducts.map((item) => (
            <div
              key={item.id}
              className={`group flex flex-col justify-between rounded-3xl border border-white/20 bg-gradient-to-br ${item.cardGradient} p-6 shadow-[0_20px_50px_rgba(10,4,32,0.5)] transition-all duration-300 hover:-translate-y-1.5 hover:border-white/40`}
            >
              <div>
                {/* Top Badge */}
                <div className="mb-4 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full bg-gradient-to-r ${item.badgeColor} px-3.5 py-1 text-xs font-black text-white shadow-md`}
                  >
                    <span>{item.badge}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                    <ShieldCheck size={14} />
                    <span>Official</span>
                  </span>
                </div>

                {/* Visual */}
                <ProductVisual
                  image={item.image}
                  title={item.title}
                  iconType={item.iconType}
                  glowColor={item.glowColor}
                />

                {/* Title & Subtitle */}
                <h2
                  className="mt-5 mb-1.5 font-black text-white leading-snug"
                  style={{
                    fontSize: 'clamp(1.35rem, 2.2vw, 1.65rem)',
                    fontFamily: "'Nunito','Sarabun',sans-serif",
                  }}
                >
                  {item.title}
                </h2>
                <p className="text-sm font-semibold text-white/75 leading-relaxed">
                  {item.subtitle}
                </p>

                {/* Highlights */}
                <ul className="mt-4 space-y-2 border-t border-white/10 pt-4">
                  {item.highlights.map((hl, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs sm:text-sm font-semibold text-white/85"
                    >
                      <Check
                        size={16}
                        className="mt-0.5 shrink-0 text-amber-300"
                      />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Price & CTA */}
              <div className="mt-6 border-t border-white/15 pt-5">
                <div className="mb-4 flex items-baseline gap-2.5">
                  <span className="text-3xl font-black text-amber-300">
                    ฿{item.price.toLocaleString()}
                  </span>
                  {item.originalPrice && (
                    <span className="text-sm font-bold text-white/45 line-through">
                      ฿{item.originalPrice.toLocaleString()}
                    </span>
                  )}
                  <span className="text-xs font-bold text-white/70">
                    {item.unit}
                  </span>
                </div>

                <Link
                  to={item.to}
                  onClick={() =>
                    publicService.logActivity?.('BTN_SHOP_BUY', {
                      productId: item.id,
                      title: item.title,
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-300 via-yellow-400 to-amber-500 px-5 py-3.5 text-base font-black text-[#1a0533] shadow-[0_8px_24px_rgba(251,191,36,0.38)] transition-all hover:-translate-y-0.5 hover:brightness-105"
                >
                  <span>{item.ctaLabel}</span>
                  <ArrowRight size={18} />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
